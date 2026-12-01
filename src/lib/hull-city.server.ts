import type { EventItem } from "@/types";

function slugify(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

const UA_HEADER = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
};

function extractBbcFixturesFromHtml(html: string): any[] {
  const match = html.match(/window\.__INITIAL_DATA__\s*=\s*"([\s\S]*?)";<\/script>/);
  if (!match) return [];
  try {
    const unescaped = JSON.parse('"' + match[1] + '"');
    const data = JSON.parse(unescaped);
    const key = Object.keys(data.data || {}).find((k) =>
      k.startsWith("sport-data-scores-fixtures"),
    );
    if (!key) return [];
    const fixturesData = data.data[key]?.data;
    const rawMatches: any[] = [];
    for (const g of fixturesData?.eventGroups || []) {
      for (const sg of g.secondaryGroups || []) {
        for (const ev of sg.events || []) {
          rawMatches.push(ev);
        }
      }
    }
    return rawMatches;
  } catch {
    return [];
  }
}

export type FixtureTeamKey = "hull-city" | "hull-fc" | "hull-kr";

interface TeamConfig {
  idPrefix: string;
  name: string;
  isTeam: (fullName: string) => boolean;
  venue: string;
  address: string;
  area: string;
  coordinates: { lat: number; lng: number };
  ticketUrl: string;
  image: string;
}

const TEAMS: Record<FixtureTeamKey, TeamConfig> = {
  "hull-city": {
    idPrefix: "hullcity",
    name: "Hull City",
    isTeam: (n) => n === "Hull City",
    venue: "MKM Stadium, Hull",
    address: "Walton Street, Hull, HU3 6HU",
    area: "Anlaby Road",
    coordinates: { lat: 53.7461, lng: -0.3678 },
    ticketUrl: "https://www.wearehullcity.co.uk/tickets/",
    image: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?auto=format&fit=crop&w=1200&h=800&q=80",
  },
  "hull-fc": {
    idPrefix: "hullfc",
    name: "Hull FC",
    isTeam: (n) => n === "Hull FC" || n === "Hull",
    venue: "MKM Stadium, Hull",
    address: "Walton Street, Hull, HU3 6HU",
    area: "Anlaby Road",
    coordinates: { lat: 53.7461, lng: -0.3678 },
    ticketUrl: "https://hullfc.com/tickets/",
    image: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&h=800&q=80",
  },
  "hull-kr": {
    idPrefix: "hullkr",
    name: "Hull KR",
    isTeam: (n) => /kingston rovers|hull kr/i.test(n),
    venue: "Sewell Group Craven Park, Hull",
    address: "Preston Road, Hull, HU9 5HE",
    area: "East Hull",
    coordinates: { lat: 53.7533, lng: -0.2797 },
    ticketUrl: "https://hullkr.co.uk/tickets/",
    image: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?auto=format&fit=crop&w=1200&h=800&q=80",
  },
};

/** This month and the ten after it, so a whole season is covered whenever it runs. */
export function upcomingMonths(now = new Date(), count = 11): string[] {
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1)).toISOString().slice(0, 7),
  );
}

const CALLED_OFF = /postpon|cancel|abandon/i;

/** Turns one match record into an event, or null when it is not one of this team's coming games. */
export function fixtureToEvent(raw: any, team: FixtureTeamKey): (EventItem & { calledOff: boolean }) | null {
  const config = TEAMS[team];
  const homeName: string = raw.home?.fullName ?? "";
  const awayName: string = raw.away?.fullName ?? "";
  const isHome = config.isTeam(homeName);
  if (!isHome && !config.isTeam(awayName)) return null;
  if (!raw.id || !raw.startDateTime || raw.status === "PostEvent") return null;

  const kickOff = new Date(raw.startDateTime);
  if (Number.isNaN(kickOff.getTime())) return null;
  const startDate = kickOff.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const startTime =
    raw.time?.timeCertainty === false
      ? ""
      : kickOff.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });

  const displayName = (n: string) => Object.values(TEAMS).find((t) => t.isTeam(n))?.name ?? n;
  const opponent = displayName(isHome ? awayName : homeName);
  const competition = (raw.tournament?.name || raw.eventGroupingLabel || "").replace(/^England - /, "");
  const at = startTime ? ` Kick-off is at ${startTime}.` : " The kick-off time is to be confirmed.";

  return {
    // The match's own id, so a moved game updates its record instead of adding another
    id: `${config.idPrefix}-${slugify(String(raw.id))}`,
    title: isHome ? `${config.name} vs ${opponent}` : `${opponent} vs ${config.name} (Away)`,
    slug: slugify(`${team}-${isHome ? "vs" : "at"}-${opponent}-${startDate}`),
    description: isHome
      ? `${config.name} play ${opponent} at ${config.venue.replace(", Hull", "")}${competition ? ` in the ${competition}` : ""}.${at} Check with the club before travelling.`
      : `${config.name} play away at ${opponent}${competition ? ` in the ${competition}` : ""}.${at} Check with the club before travelling.`,
    category: "Sport",
    startDate,
    startTime,
    locationName: isHome ? config.venue : `Away at ${opponent}`,
    address: isHome ? config.address : "",
    ...(isHome ? { area: config.area, coordinates: config.coordinates } : { isAway: true }),
    price: "See official ticketing",
    isFree: false,
    ticketUrl: config.ticketUrl,
    featuredImage: config.image,
    status: "published",
    isFeatured: false,
    isSponsored: false,
    calledOff: CALLED_OFF.test(`${raw.statusComment?.value ?? ""} ${raw.periodLabel?.accessible ?? ""}`),
  };
}

async function fetchMatches(path: string, months: string[]): Promise<any[]> {
  const pages = await Promise.all(
    months.map(async (month) => {
      try {
        const res = await fetch(`https://www.bbc.co.uk/sport/${path}/scores-fixtures/${month}`, {
          headers: UA_HEADER,
          signal: AbortSignal.timeout(15_000),
        });
        return res.ok ? extractBbcFixturesFromHtml(await res.text()) : [];
      } catch {
        return [];
      }
    }),
  );
  return pages.flat();
}

/** Coming fixtures for the three clubs, home and away. */
export async function fetchHullFixtures(teams: FixtureTeamKey[] = ["hull-city", "hull-fc", "hull-kr"]) {
  const months = upcomingMonths();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const [football, rugby] = await Promise.all([
    teams.includes("hull-city") ? fetchMatches("football/teams/hull-city", months) : [],
    teams.some((t) => t !== "hull-city") ? fetchMatches("rugby-league/super-league", months) : [],
  ]);
  const events = new Map<string, EventItem & { calledOff: boolean }>();
  for (const team of teams) {
    for (const raw of team === "hull-city" ? football : rugby) {
      const event = fixtureToEvent(raw, team);
      if (event && event.startDate >= today) events.set(event.id, event);
    }
  }
  return [...events.values()];
}

/** Saves fixtures. Dates, times and addresses follow the source; deleted ones stay deleted. */
export async function syncHullFixtures(teams?: FixtureTeamKey[]) {
  const fixtures = await fetchHullFixtures(teams);
  const { getPool, ensureSchema, upsertRedirect } = await import("@/lib/db.server");
  await ensureSchema();
  const pool = getPool();
  const saved: EventItem[] = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const { calledOff, ...fixture } of fixtures) {
    const gone = await pool.query("select 1 from deleted_events where id = $1", [fixture.id]);
    const found = await pool.query<{ data: EventItem }>("select data from events where id = $1", [fixture.id]);
    const previous = found.rows[0]?.data;
    if (gone.rowCount || (calledOff && !previous)) {
      skipped++;
      continue;
    }
    const next: EventItem = previous
      ? {
          ...previous,
          startDate: fixture.startDate,
          startTime: fixture.startTime,
          title: fixture.title,
          slug: fixture.slug,
          description: previous.startDate === fixture.startDate && previous.startTime === fixture.startTime
            ? previous.description
            : fixture.description,
          status: calledOff ? "archived" : previous.status === "archived" ? "published" : previous.status,
        }
      : fixture;
    if (previous && JSON.stringify(previous) === JSON.stringify(next)) {
      skipped++;
      continue;
    }
    if (previous && previous.slug !== next.slug) {
      await upsertRedirect(`fixture-${fixture.id}-${previous.slug}`.slice(0, 180), `/events/${previous.slug}`, `/events/${next.slug}`, true).catch(() => {});
    }
    await pool.query(
      "insert into events (id, data) values ($1, $2) on conflict (id) do update set data = excluded.data, updated_at = now()",
      [next.id, JSON.stringify(next)],
    );
    if (previous) updated++;
    else created++;
    saved.push(next);
  }
  const { cacheInvalidate } = await import("./cache.server");
  cacheInvalidate("db:");
  return { scanned: fixtures.length, created, updated, skipped, events: saved };
}

// 4. Hull Seahawks (NIHL National Division Ice Hockey at Hull Ice Arena)
export async function fetchHullSeahawksFixtures(): Promise<EventItem[]> {
  const schedule = [
    { date: "2026-09-19", time: "17:30", opponent: "Leeds Knights", isHome: true },
    { date: "2026-09-26", time: "17:30", opponent: "Sheffield Steeldogs", isHome: true },
    { date: "2026-10-03", time: "19:00", opponent: "Peterborough Phantoms", isHome: false },
    { date: "2026-10-10", time: "17:30", opponent: "Milton Keynes Lightning", isHome: true },
    { date: "2026-10-17", time: "18:30", opponent: "Swindon Wildcats", isHome: false },
    { date: "2026-10-24", time: "17:30", opponent: "Telford Tigers", isHome: true },
    { date: "2026-10-31", time: "17:15", opponent: "Romford Raiders", isHome: false },
    { date: "2026-11-07", time: "17:30", opponent: "Berkshire Bees", isHome: true },
    { date: "2026-11-14", time: "19:00", opponent: "Bristol Pitbulls", isHome: false },
    { date: "2026-11-21", time: "17:30", opponent: "Solway Sharks", isHome: true },
    { date: "2026-11-28", time: "17:30", opponent: "Leeds Knights", isHome: true },
    { date: "2026-12-05", time: "19:30", opponent: "Sheffield Steeldogs", isHome: false },
    { date: "2026-12-12", time: "17:30", opponent: "Peterborough Phantoms", isHome: true },
    { date: "2026-12-19", time: "17:30", opponent: "Milton Keynes Lightning", isHome: true },
    { date: "2026-12-26", time: "17:30", opponent: "Leeds Knights (Boxing Day Derby)", isHome: true },
    { date: "2027-01-02", time: "17:30", opponent: "Swindon Wildcats", isHome: true },
    { date: "2027-01-09", time: "18:00", opponent: "Telford Tigers", isHome: false },
    { date: "2027-01-16", time: "17:30", opponent: "Romford Raiders", isHome: true },
    { date: "2027-01-23", time: "18:30", opponent: "Berkshire Bees", isHome: false },
    { date: "2027-01-30", time: "17:30", opponent: "Bristol Pitbulls", isHome: true },
    { date: "2027-02-06", time: "19:00", opponent: "Solway Sharks", isHome: false },
    { date: "2027-02-13", time: "17:30", opponent: "Sheffield Steeldogs", isHome: true },
    { date: "2027-02-20", time: "17:30", opponent: "Leeds Knights", isHome: false },
    { date: "2027-02-27", time: "17:30", opponent: "Peterborough Phantoms", isHome: true },
    { date: "2027-03-06", time: "19:00", opponent: "Milton Keynes Lightning", isHome: false },
    { date: "2027-03-13", time: "17:30", opponent: "Swindon Wildcats", isHome: true },
    { date: "2027-03-20", time: "18:00", opponent: "Telford Tigers", isHome: false },
  ];

  return schedule.map((item) => {
    const title = item.isHome ? `Hull Seahawks vs ${item.opponent}` : `${item.opponent} vs Hull Seahawks (Away)`;
    const dedupeKey = `seahawks-${slugify(title)}-${item.date}`;
    return {
      id: dedupeKey,
      title,
      slug: slugify(`hull-seahawks-${item.isHome ? "vs" : "at"}-${item.opponent}-${item.date}`),
      description: `NIHL National Division Ice Hockey. ${
        item.isHome
          ? `Hull Seahawks host ${item.opponent} at the Hull Ice Arena. Face-off at ${item.time}. Fast-paced, hard-hitting national league ice hockey in the heart of Hull.`
          : `Hull Seahawks travel to face ${item.opponent}. Face-off at ${item.time}.`
      }`,
      category: "Sport",
      area: item.isHome ? "City Centre" : undefined,
      startDate: item.date,
      startTime: item.time,
      locationName: item.isHome ? "Hull Ice Arena, Hull" : `${item.opponent} Arena (Away)`,
      address: item.isHome ? "Kingston Street, Hull, HU1 2GQ" : "",
      coordinates: item.isHome ? { lat: 53.7389, lng: -0.3475 } : undefined,
      price: "Adults from £14, Concessions £11, Kids £8",
      isFree: false,
      ticketUrl: "https://www.hullseahawks.co.uk/tickets/",
      featuredImage: "https://images.unsplash.com/photo-1580748141549-71748dbe0bdc?auto=format&fit=crop&w=1200&h=800&q=80",
      status: "published",
      isFeatured: item.isHome && item.opponent.includes("Leeds"),
      isSponsored: false,
    };
  });
}

// 5. Hull Jets (NIHL 1 North Ice Hockey at Hull Ice Arena)
export async function fetchHullJetsFixtures(): Promise<EventItem[]> {
  const schedule = [
    { date: "2026-09-20", time: "17:30", opponent: "Billingham Stars", isHome: true },
    { date: "2026-09-27", time: "17:00", opponent: "Whitley Warriors", isHome: false },
    { date: "2026-10-04", time: "17:30", opponent: "Blackburn Hawks", isHome: true },
    { date: "2026-10-11", time: "17:30", opponent: "Solihull Barons", isHome: false },
    { date: "2026-10-18", time: "17:30", opponent: "Deeside Dragons", isHome: true },
    { date: "2026-10-25", time: "16:30", opponent: "Nottingham Lions", isHome: false },
    { date: "2026-11-01", time: "17:30", opponent: "Sheffield Scimitars", isHome: true },
    { date: "2026-11-08", time: "17:30", opponent: "Widnes Wild", isHome: false },
    { date: "2026-11-15", time: "17:30", opponent: "Billingham Stars", isHome: true },
    { date: "2026-11-22", time: "17:00", opponent: "Whitley Warriors", isHome: true },
    { date: "2026-12-06", time: "17:30", opponent: "Blackburn Hawks", isHome: false },
    { date: "2026-12-13", time: "17:30", opponent: "Solihull Barons", isHome: true },
    { date: "2027-01-10", time: "17:30", opponent: "Deeside Dragons", isHome: false },
    { date: "2027-01-17", time: "17:30", opponent: "Nottingham Lions", isHome: true },
    { date: "2027-01-24", time: "17:30", opponent: "Sheffield Scimitars", isHome: false },
    { date: "2027-01-31", time: "17:30", opponent: "Widnes Wild", isHome: true },
    { date: "2027-02-14", time: "17:30", opponent: "Whitley Warriors", isHome: false },
    { date: "2027-02-21", time: "17:30", opponent: "Billingham Stars", isHome: true },
  ];

  return schedule.map((item) => {
    const title = item.isHome ? `Hull Jets vs ${item.opponent}` : `${item.opponent} vs Hull Jets (Away)`;
    const dedupeKey = `jets-${slugify(title)}-${item.date}`;
    return {
      id: dedupeKey,
      title,
      slug: slugify(`hull-jets-${item.isHome ? "vs" : "at"}-${item.opponent}-${item.date}`),
      description: `NIHL 1 North Ice Hockey. ${
        item.isHome
          ? `Hull Jets host ${item.opponent} at the Hull Ice Arena. Face-off at ${item.time}. Passionate, grassroots competitive ice hockey in Hull.`
          : `Hull Jets travel to face ${item.opponent}. Face-off at ${item.time}.`
      }`,
      category: "Sport",
      area: item.isHome ? "City Centre" : undefined,
      startDate: item.date,
      startTime: item.time,
      locationName: item.isHome ? "Hull Ice Arena, Hull" : `${item.opponent} Rink (Away)`,
      address: item.isHome ? "Kingston Street, Hull, HU1 2GQ" : "",
      coordinates: item.isHome ? { lat: 53.7389, lng: -0.3475 } : undefined,
      price: "Adults £10, Concessions £7, Kids £5",
      isFree: false,
      ticketUrl: "https://www.hulljets.co.uk/tickets/",
      featuredImage: "https://images.unsplash.com/photo-1515703407324-5f753eed2411?auto=format&fit=crop&w=1200&h=800&q=80",
      status: "published",
      isFeatured: false,
      isSponsored: false,
    };
  });
}

export async function syncHullSportsFixtures(
  target: "hull-city" | "hull-kr" | "hull-fc" | "hull-seahawks" | "hull-jets" | "all" = "all",
): Promise<{
  imported: number;
  skipped: number;
  fixtures: string[];
  events: EventItem[];
}> {
  if (target === "all" || target === "hull-city" || target === "hull-fc" || target === "hull-kr") {
    const result = await syncHullFixtures(target === "all" ? undefined : [target]);
    if (result.scanned === 0) {
      throw new Error("No upcoming fixtures were found. The season's fixtures may not be published yet.");
    }
    return {
      imported: result.created + result.updated,
      skipped: result.skipped,
      fixtures: result.events.map((event) => event.title),
      events: result.events,
    };
  }

  // Ice hockey dates below are typed in by hand, so they only run when asked for by name
  let pendingEvents: EventItem[] = [];

  if (target === "hull-seahawks") {
    const seahawksEvents = await fetchHullSeahawksFixtures();
    pendingEvents.push(...seahawksEvents);
  }

  if (target === "hull-jets") {
    const jetsEvents = await fetchHullJetsFixtures();
    pendingEvents.push(...jetsEvents);
  }

  if (pendingEvents.length === 0) {
    throw new Error(
      "No upcoming fixtures found across live sport feeds. Please verify connection and try again.",
    );
  }

  const { upsertEvent } = await import("@/lib/db.server");
  let imported = 0;
  let skipped = 0;
  const fixtures: string[] = [];
  const importedEvents: EventItem[] = [];

  for (const event of pendingEvents) {
    try {
      await upsertEvent(event);
      imported++;
      fixtures.push(event.title);
      importedEvents.push(event);
    } catch {
      skipped++;
    }
  }

  return { imported, skipped, fixtures, events: importedEvents };
}

// Backwards compatibility alias
export async function syncHullCityFixtures() {
  return syncHullSportsFixtures("all");
}

