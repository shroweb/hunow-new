/**
 * When seasonal guides belong on the front page, by month and day. They stay published and
 * searchable all year; this only decides whether they are promoted.
 */
const SEASONS: { name: string; match: RegExp; from: string; to: string }[] = [
  { name: "fair", match: /hull-fair(?!-history)/, from: "08-15", to: "10-20" },
  { name: "fireworks", match: /bonfire|fireworks(?!.*new-year)/, from: "10-01", to: "11-08" },
  { name: "christmas", match: /christmas|santa|panto/, from: "11-01", to: "12-27" },
  { name: "new-year", match: /new-years?-eve/, from: "11-15", to: "12-31" },
  { name: "summer", match: /summer/, from: "05-01", to: "09-15" },
  { name: "pride", match: /\bpride\b/, from: "06-01", to: "08-15" },
  { name: "sesh", match: /humber-street-sesh/, from: "06-15", to: "08-31" },
];

export function seasonOf(slug: string): string | null {
  return SEASONS.find((s) => s.match.test(slug))?.name ?? null;
}

/** True for anything that is not seasonal, or whose season includes the given date. */
export function isInSeason(slug: string, isoDate: string): boolean {
  const season = SEASONS.find((s) => s.match.test(slug));
  if (!season) return true;
  const day = isoDate.slice(5, 10);
  return day >= season.from && day <= season.to;
}
