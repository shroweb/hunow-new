import type { EventItem } from "@/types";

export interface Venue {
  slug: string;
  name: string;
  /** Matches the venue name the importers store on each event */
  match: RegExp;
  kind: string;
  intro: string;
  address: string;
  website: string;
  mapsQuery: string;
  gettingThere: string;
}

export const VENUES: Venue[] = [
  {
    slug: "connexin-live",
    name: "Connexin Live",
    match: /connexin live/i,
    kind: "Arena",
    intro:
      "Hull's arena on Myton Street, home to touring concerts, comedy, family shows, darts and boxing.",
    address: "Myton Street, Hull HU1 2PS",
    website: "https://connexinlivehull.com/whats-on/",
    mapsQuery: "Connexin Live, Myton Street, Hull",
    gettingThere:
      "About a five minute walk from Hull Paragon Interchange. Princes Quay and Osborne Street car parks are close by.",
  },
  {
    slug: "hull-city-hall",
    name: "Hull City Hall",
    match: /hull city hall/i,
    kind: "Concert hall",
    intro:
      "The concert hall on Queen Victoria Square, with tribute shows, comedy, orchestras, organ recitals and dances.",
    address: "Queen Victoria Square, Carr Lane, Hull HU1 3RQ",
    website: "https://www.hulltheatres.co.uk/events",
    mapsQuery: "Hull City Hall, Queen Victoria Square, Hull",
    gettingThere:
      "In the city centre, about a five minute walk from Hull Paragon Interchange. Princes Quay is the nearest large car park.",
  },
  {
    slug: "hull-new-theatre",
    name: "Hull New Theatre",
    match: /hull new theatre/i,
    kind: "Theatre",
    intro:
      "Hull's largest theatre on Kingston Square, with touring musicals, plays, ballet, opera and the Christmas pantomime.",
    address: "Kingston Square, Hull HU1 3HF",
    website: "https://www.hulltheatres.co.uk/events",
    mapsQuery: "Hull New Theatre, Kingston Square, Hull",
    gettingThere:
      "About a ten minute walk from Hull Paragon Interchange. City centre car parks are a short walk away.",
  },
  {
    slug: "hull-truck-theatre",
    name: "Hull Truck Theatre",
    match: /hull truck/i,
    kind: "Theatre",
    intro: "The theatre on Ferensway known for new plays, comedy, music and its own Christmas shows.",
    address: "50 Ferensway, Hull HU2 8LB",
    website: "https://www.hulltruck.co.uk/whats-on/",
    mapsQuery: "Hull Truck Theatre, Ferensway, Hull",
    gettingThere: "Next door to Hull Paragon Interchange, so a couple of minutes on foot from trains and buses.",
  },
  {
    slug: "polar-bear",
    name: "Polar Bear Music Club",
    match: /polar bear/i,
    kind: "Music venue",
    intro: "The independent music venue on Spring Bank, with live bands, club nights and weekly jam sessions.",
    address: "229 Spring Bank, Hull HU3 1LR",
    website: "https://www.polarbearmusicclub.co.uk/whatson",
    mapsQuery: "Polar Bear Music Club, 229 Spring Bank, Hull",
    gettingThere: "About a 15 minute walk from Hull Paragon Interchange, with buses along Spring Bank.",
  },
  {
    slug: "adelphi",
    name: "The New Adelphi Club",
    match: /adelphi/i,
    kind: "Music venue",
    intro: "The long-running independent gig venue on De Grey Street, off Princes Avenue.",
    address: "89 De Grey Street, Hull HU5 2RU",
    website: "https://www.theadelphi.com/events/",
    mapsQuery: "The New Adelphi Club, 89 De Grey Street, Hull",
    gettingThere: "Off Princes Avenue and Newland Avenue, about 25 minutes on foot from the city centre or a short bus ride.",
  },
  {
    slug: "mkm-stadium",
    name: "MKM Stadium",
    match: /^mkm stadium/i,
    kind: "Stadium",
    intro: "Home of Hull City and Hull FC, off Anlaby Road in west Hull.",
    address: "Walton Street, Hull HU3 6HU",
    website: "https://www.wearehullcity.co.uk/",
    mapsQuery: "MKM Stadium, Walton Street, Hull",
    gettingThere:
      "About a 15 minute walk from Hull Paragon Interchange along Anlaby Road, with buses along Anlaby Road too. Parking is limited on match days.",
  },
  {
    slug: "craven-park",
    name: "Sewell Group Craven Park",
    match: /craven park/i,
    kind: "Stadium",
    intro: "Home of Hull KR, on Preston Road in east Hull.",
    address: "Preston Road, Hull HU9 5HE",
    website: "https://www.hullkr.co.uk/",
    mapsQuery: "Sewell Group Craven Park, Preston Road, Hull",
    gettingThere: "In east Hull, with buses from the city centre along Holderness Road. Allow extra time on match days.",
  },
];

export const findVenue = (slug: string) => VENUES.find((v) => v.slug === slug);

export function venueForEvent(event: Pick<EventItem, "locationName">): Venue | undefined {
  return VENUES.find((v) => v.match.test(event.locationName || ""));
}

/** Upcoming published events at a venue, soonest first. A show already running sorts as today. */
export function upcomingAtVenue(events: EventItem[], venue: Venue, today: string): EventItem[] {
  return events
    .filter(
      (e) =>
        e.status === "published" &&
        !e.isAway &&
        venue.match.test(e.locationName || "") &&
        (e.endDate || e.startDate) >= today,
    )
    .sort((a, b) => (a.startDate < today ? today : a.startDate).localeCompare(b.startDate < today ? today : b.startDate));
}

/** Friday to Sunday of this weekend in Hull. From Monday to Thursday that means the coming one. */
export function weekendDates(now = new Date()): { friday: string; saturday: string; sunday: string } {
  const today = now.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const base = new Date(`${today}T12:00:00Z`);
  const day = base.getUTCDay(); // 0 Sunday … 6 Saturday
  const toFriday = day === 0 ? -2 : day === 6 ? -1 : 5 - day;
  const at = (offset: number) => {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + toFriday + offset);
    return d.toISOString().slice(0, 10);
  };
  return { friday: at(0), saturday: at(1), sunday: at(2) };
}

/** Whether an event has a performance on the given day. */
export const isOn = (e: Pick<EventItem, "startDate" | "endDate">, date: string) =>
  e.startDate <= date && (e.endDate || e.startDate) >= date;
