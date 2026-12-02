import type { EventItem } from "@/types";

export interface SeasonalPage {
  slug: string;
  name: string;
  /** Headline once the dates are known */
  heading: (range: string) => string;
  description: (range: string, count: number) => string;
  intro: string;
  /** The window for each year we know about, inclusive. Unknown years show no dates. */
  windows: Record<number, { from: string; to: string; note?: string }>;
  /** Which events belong on the page */
  include: (e: EventItem) => boolean;
  tips: string[];
  guides: { href: string; label: string }[];
}

const family = (e: EventItem) => e.category === "Family" || /\b(kids|children|family|panto|pantomime)\b/i.test(e.title);
const evening = (e: EventItem) => ["Music", "Comedy", "Theatre", "Nightlife", "Arts"].includes(e.category);

export const SEASONAL_PAGES: SeasonalPage[] = [
  {
    slug: "things-to-do-in-hull-in-january",
    name: "January in Hull",
    heading: (r) => `Things to do in Hull in ${r || "January"}`,
    description: (r, n) =>
      `${n ? `${n} events` : "Events"} in Hull in ${r || "January"}: gigs, theatre, comedy, sport and family days out, with dates from the venues.`,
    intro:
      "January in Hull is quieter than December, which makes it a good month for gigs at the smaller venues, theatre tickets that are easier to get and the start of the new sporting fixtures.",
    windows: { 2027: { from: "2027-01-01", to: "2027-01-31" } },
    include: () => true,
    tips: [
      "Pantomimes and Christmas shows often run into the first days of January, so check the end dates below.",
      "Most of Hull's museums, including the Ferens Art Gallery and the Streetlife Museum, are free to visit.",
    ],
    guides: [
      { href: "/guides/free-things-to-do-with-kids-in-hull", label: "Free things to do with kids in Hull" },
      { href: "/guides/best-sunday-roasts-hull-east-yorkshire", label: "Best Sunday roasts in Hull" },
    ],
  },
  {
    slug: "valentines-day-in-hull",
    name: "Valentine's Day in Hull",
    heading: (r) => `Valentine's Day in Hull ${r}`,
    description: (r, n) =>
      `Things to do in Hull for Valentine's Day ${r}: ${n ? `${n} gigs, shows and comedy nights` : "gigs, shows and comedy nights"} around 14 February, plus ideas for the evening.`,
    intro:
      "Valentine's Day falls on a Sunday in 2027, so the Friday and Saturday before are the busiest nights. These are the gigs, shows and comedy nights on that weekend.",
    windows: { 2027: { from: "2027-02-12", to: "2027-02-14" } },
    include: (e) => evening(e) && !family(e),
    tips: [
      "Restaurants book up early for the Saturday, so reserve a table before you buy show tickets.",
      "Most of the city centre venues are within a 15 minute walk of each other if you want dinner before a show.",
    ],
    guides: [{ href: "/eat/best-takeaways-in-hull", label: "The best takeaways in Hull" }],
  },
  {
    slug: "february-half-term-in-hull",
    name: "February half term in Hull",
    heading: (r) => `February half term in Hull ${r}`,
    description: (r, n) =>
      `Things to do with kids in Hull over February half term ${r}: ${n ? `${n} family shows and events` : "family shows and events"}, plus free days out.`,
    intro:
      "Hull City Council schools are expected to break up for February half term from Monday 8 to Friday 12 February 2027. Academies can set their own dates, so check with your school.",
    windows: { 2027: { from: "2027-02-06", to: "2027-02-14", note: "Half term dates are from school holiday listings for Hull City Council schools." } },
    include: family,
    tips: [
      "The Deep is Hull's biggest family attraction, and Hull's council-run museums are free.",
      "Family shows sell out at half term, so book ahead where there's a ticket link.",
    ],
    guides: [{ href: "/guides/free-things-to-do-with-kids-in-hull", label: "Free things to do with kids in Hull" }],
  },
  {
    slug: "mothers-day-in-hull",
    name: "Mother's Day in Hull",
    heading: (r) => `Mother's Day in Hull ${r}`,
    description: (r, n) =>
      `Ideas for Mother's Day in Hull ${r}: ${n ? `${n} shows and events that weekend` : "shows and events that weekend"}, Sunday lunches and days out.`,
    intro:
      "Mother's Day in the UK is on Sunday 7 March 2027. Here's what's on in Hull that weekend, with ideas for Sunday lunch nearby.",
    windows: { 2027: { from: "2027-03-05", to: "2027-03-07" } },
    include: (e) => e.category !== "Nightlife" && e.category !== "Sport",
    tips: [
      "Sunday lunch is the busiest service of the year on Mother's Day, so book early.",
      "Matinee performances are a good fit if you want to be home by the evening.",
    ],
    guides: [{ href: "/guides/best-sunday-roasts-hull-east-yorkshire", label: "Best Sunday roasts in Hull" }],
  },
  {
    slug: "easter-in-hull",
    name: "Easter in Hull",
    heading: (r) => `Easter in Hull ${r}`,
    description: (r, n) =>
      `Things to do in Hull over the Easter holidays ${r}: ${n ? `${n} family shows, gigs and events` : "family shows, gigs and events"}, plus free days out.`,
    intro:
      "Easter Sunday is 28 March 2027. Hull City Council schools are expected to be off from Monday 22 March to Friday 2 April, though academies can differ.",
    windows: { 2027: { from: "2027-03-20", to: "2027-04-04", note: "Holiday dates are from school holiday listings for Hull City Council schools." } },
    include: () => true,
    tips: [
      "Good Friday and Easter Monday are bank holidays, so check opening times before you set off.",
      "Family shows over Easter sell out, so book early where there's a ticket link.",
    ],
    guides: [{ href: "/guides/free-things-to-do-with-kids-in-hull", label: "Free things to do with kids in Hull" }],
  },
];

export const findSeasonalPage = (slug: string) => SEASONAL_PAGES.find((p) => p.slug === slug);

/** The window that is current or next. Undefined once every known window has passed. */
export function currentWindow(page: SeasonalPage, today: string) {
  return Object.values(page.windows)
    .filter((w) => w.to >= today)
    .sort((a, b) => a.from.localeCompare(b.from))[0];
}

export function rangeLabel(from: string, to: string): string {
  const d = (iso: string, opts: Intl.DateTimeFormatOptions) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
  if (from.slice(0, 7) === to.slice(0, 7) && from.slice(8) === "01") return d(from, { month: "long", year: "numeric" });
  return from.slice(0, 7) === to.slice(0, 7)
    ? `${d(from, { day: "numeric" })}–${d(to, { day: "numeric", month: "long", year: "numeric" })}`
    : `${d(from, { day: "numeric", month: "short" })}–${d(to, { day: "numeric", month: "short", year: "numeric" })}`;
}

/** Pages worth pointing to now: from six weeks before until the window ends. */
export function seasonalPagesInSeason(today: string) {
  const lead = new Date(`${today}T12:00:00Z`);
  lead.setUTCDate(lead.getUTCDate() + 42);
  const horizon = lead.toISOString().slice(0, 10);
  return SEASONAL_PAGES.filter((p) => {
    const w = currentWindow(p, today);
    return w && w.from <= horizon;
  });
}
