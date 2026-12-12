import type { EventItem } from "@/types";

export type FixtureTeam = "hull-city" | "hull-fc" | "hull-kr" | "hull-seahawks" | "hull-jets";

export const FIXTURE_TEAMS = {
  "hull-city": {
    name: "Hull City",
    sport: "Football",
    venue: "MKM Stadium",
    description:
      "Upcoming Hull City AFC fixtures, kick-off times and match details, including home games at the MKM Stadium and away matches.",
  },
  "hull-fc": {
    name: "Hull FC",
    sport: "Rugby League",
    venue: "MKM Stadium",
    description:
      "Upcoming Hull FC fixtures, kick-off times and match details for home and away Super League games.",
  },
  "hull-kr": {
    name: "Hull KR",
    sport: "Rugby League",
    venue: "Sewell Group Craven Park",
    description:
      "Upcoming Hull KR fixtures, kick-off times and match details for home and away Super League games.",
  },
  "hull-seahawks": {
    name: "Hull Seahawks",
    sport: "Ice Hockey",
    venue: "Hull Ice Arena",
    description:
      "Upcoming Hull Seahawks fixtures and face-off times for NIHL National ice hockey, including home games at the Hull Ice Arena.",
  },
  "hull-jets": {
    name: "Hull Jets",
    sport: "Ice Hockey",
    venue: "Hull Ice Arena",
    description:
      "Upcoming Hull Jets fixtures and face-off times for NIHL North 1 ice hockey, including home games at the Hull Ice Arena.",
  },
} as const;

export function eventMatchesFixtureTeam(event: EventItem, team: FixtureTeam) {
  if (event.status !== "published") return false;

  const title = event.title.toLowerCase();
  const category = event.category.toLowerCase();
  const tags = (event.tags || []).map((tag) => tag.toLowerCase());
  const isMatchTitle = title.includes(" vs ") || title.includes(" (away)");

  if (team === "hull-city") {
    return (
      event.id.startsWith("hullcity-") ||
      event.slug.startsWith("hull-city-vs-") ||
      event.slug.startsWith("hull-city-at-") ||
      category === "hull-city" ||
      tags.some((tag) => tag === "hull city" || tag === "hull city afc") ||
      (isMatchTitle && title.includes("hull city") && !title.includes("hull fc"))
    );
  }

  if (team === "hull-fc") {
    return (
      event.id.startsWith("hullfc-") ||
      event.slug.startsWith("hull-fc-vs-") ||
      event.slug.startsWith("hull-fc-at-") ||
      category === "hull-fc" ||
      tags.some((tag) => tag === "hull fc" || tag === "hull f.c.") ||
      (isMatchTitle &&
        (title.includes("hull fc") || title.includes("hull f.c.")) &&
        !title.includes("hull kr"))
    );
  }

  if (team === "hull-seahawks") {
    return (
      event.id.startsWith("seahawks-") ||
      category === "hull-seahawks" ||
      tags.some((tag) => tag === "hull seahawks") ||
      (isMatchTitle && title.includes("hull seahawks"))
    );
  }

  if (team === "hull-jets") {
    return (
      event.id.startsWith("jets-") ||
      category === "hull-jets" ||
      tags.some((tag) => tag === "hull jets") ||
      (isMatchTitle && title.includes("hull jets"))
    );
  }

  return (
    event.id.startsWith("hullkr-") ||
    event.slug.startsWith("hull-kr-vs-") ||
    event.slug.startsWith("hull-kr-at-") ||
    category === "hull-kr" ||
    tags.some((tag) => tag === "hull kr" || tag === "hull kingston rovers") ||
    (isMatchTitle && (title.includes("hull kr") || title.includes("hull kingston rovers")))
  );
}

/**
 * Individual match pages are near-identical templates, so they're kept out of
 * search; the team fixture pages are the ones meant to rank.
 */
export function isSportsFixture(event: EventItem) {
  return (Object.keys(FIXTURE_TEAMS) as FixtureTeam[]).some((team) =>
    // Page data can leave out status; only match on what the event is
    eventMatchesFixtureTeam({ ...event, status: "published" }, team),
  );
}

/** Upcoming matches for a club, soonest first, with derbies listed once. */
export function upcomingFixtures(events: EventItem[], team: FixtureTeam, today: string) {
  return events
    .filter(
      (event) =>
        (event.endDate || event.startDate) >= today && eventMatchesFixtureTeam(event, team),
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .filter(
      (event, index, all) =>
        index ===
        all.findIndex((other) => other.startDate === event.startDate && other.startTime === event.startTime),
    );
}

/** schema.org SportsEvent list for a club's fixture page. */
export function fixtureSchema(team: FixtureTeam, events: EventItem[], today: string) {
  const fixtures = upcomingFixtures(events, team, today).slice(0, 40);
  if (!fixtures.length) return [];
  return [
    {
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: `${FIXTURE_TEAMS[team].name} fixtures`,
        itemListElement: fixtures.map((e, i) => ({
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": "SportsEvent",
            name: e.title,
            startDate: e.startTime ? `${e.startDate}T${e.startTime}` : e.startDate,
            eventStatus: "https://schema.org/EventScheduled",
            eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
            sport: FIXTURE_TEAMS[team].sport,
            location: {
              "@type": "Place",
              name: e.locationName,
              ...(e.address ? { address: e.address } : {}),
            },
            ...(e.ticketUrl ? { url: e.ticketUrl } : {}),
          },
        })),
      }),
    },
  ];
}
