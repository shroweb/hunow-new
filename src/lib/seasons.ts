/**
 * Seasons decide when seasonal stories are promoted on the homepage. The stories stay
 * published and searchable all year. Dates and an on/off switch can be changed in admin
 * (Homepage → Seasons); these are the defaults.
 */
export interface Season {
  name: string;
  label: string;
  match: RegExp;
  /** Month-day, inclusive */
  from: string;
  to: string;
  /** The season's own landing page, if it has one */
  hub?: string;
}

export const SEASONS: Season[] = [
  { name: "fair", label: "Hull Fair", match: /hull-fair/, from: "08-01", to: "10-20", hub: "/hull-fair" },
  { name: "fireworks", label: "Bonfire night", match: /bonfire|fireworks(?!.*new-year)/, from: "10-01", to: "11-08" },
  { name: "christmas", label: "Christmas", match: /christmas|santa|panto/, from: "11-01", to: "12-27", hub: "/christmas-lights-switch-on" },
  { name: "new-year", label: "New Year's Eve", match: /new-years?-eve/, from: "11-15", to: "12-31" },
  { name: "summer", label: "Summer", match: /summer/, from: "05-01", to: "09-15" },
  { name: "pride", label: "Pride in Hull", match: /\bpride\b/, from: "06-01", to: "08-15", hub: "/hull-pride" },
  { name: "sesh", label: "Humber Street Sesh", match: /humber-street-sesh/, from: "06-15", to: "08-31", hub: "/humber-street-sesh" },
  { name: "freedom", label: "Freedom Festival", match: /freedom-festival/, from: "07-15", to: "09-10", hub: "/freedom-festival" },
];

export type SeasonMode = "auto" | "on" | "off";
export type SeasonOverrides = Record<string, { from?: string; to?: string; mode?: SeasonMode }>;

/** Reads the admin's choices from the home_seasons setting. Bad JSON means no overrides. */
export function parseSeasonOverrides(raw?: string): SeasonOverrides {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function resolvedSeasons(overrides: SeasonOverrides = {}) {
  return SEASONS.map((s) => {
    const o = overrides[s.name] ?? {};
    return { ...s, from: o.from || s.from, to: o.to || s.to, mode: (o.mode ?? "auto") as SeasonMode };
  });
}

export function seasonOf(slug: string): string | null {
  return SEASONS.find((s) => s.match.test(slug))?.name ?? null;
}

/** Whether a season is promoted on a date, after any admin override. */
export function seasonIsLive(season: { from: string; to: string; mode: SeasonMode }, isoDate: string) {
  if (season.mode === "on") return true;
  if (season.mode === "off") return false;
  const day = isoDate.slice(5, 10);
  // A window can run over the new year, e.g. 12-01 to 01-06
  return season.from <= season.to ? day >= season.from && day <= season.to : day >= season.from || day <= season.to;
}

/** True for anything that is not seasonal, or whose season is live on the given date. */
export function isInSeason(slug: string, isoDate: string, overrides: SeasonOverrides = {}): boolean {
  const season = resolvedSeasons(overrides).find((s) => s.match.test(slug));
  return season ? seasonIsLive(season, isoDate) : true;
}
