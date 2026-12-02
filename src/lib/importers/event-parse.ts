/** Pure parsing helpers for venue listings. No network or database access, so they can be unit tested. */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", hellip: "…", pound: "£",
  ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", eacute: "é",
};

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole);
}

export function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Reads the date text venues print on their listings, including ordinals and ranges:
 *   "SUNDAY, 17TH JANUARY 2027", "FRIDAY 18TH TO SUNDAY 20TH DECEMBER 2026",
 *   "SATURDAY 3 & SUNDAY 4 APRIL 2027", "10 Dec - 31 Dec 2026", "12 Dec - 23 Jan 2027".
 * Returns null when no day, month and year can be read: we never guess a date.
 */
export function parseDateRange(text: string): { startDate: string; endDate?: string } | null {
  const clean = decodeEntities(text).toLowerCase().replace(/,/g, " ");
  const tokens =
    clean.match(/\b20\d\d\b|\b\d{1,2}(?:st|nd|rd|th)?\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/g) ??
    [];

  const points: { day: number; month?: number; year?: number }[] = [];
  for (const token of tokens) {
    const last = points[points.length - 1];
    if (/^20\d\d$/.test(token)) {
      if (last) last.year = Number(token);
    } else if (/^\d/.test(token)) {
      const day = parseInt(token, 10);
      if (day >= 1 && day <= 31) points.push({ day });
    } else if (last && last.month === undefined) {
      last.month = MONTHS.indexOf(token.slice(0, 3));
    }
  }
  if (!points.length) return null;

  // Month and year are often only printed once, on the last date of the range.
  for (let i = points.length - 2; i >= 0; i--) {
    const next = points[i + 1];
    const month = points[i].month ?? next.month;
    if (month === undefined) return null;
    points[i].month = month;
    if (points[i].year === undefined && next.year !== undefined) {
      const crossesYear = month > (next.month ?? month);
      points[i].year = crossesYear ? next.year - 1 : next.year;
    }
  }

  const first = points[0];
  const end = points[points.length - 1];
  if (first.month === undefined || first.year === undefined) return null;
  if (end.month === undefined || end.year === undefined) return null;

  const startDate = iso(first.year, first.month, first.day);
  const endDate = iso(end.year, end.month, end.day);
  return endDate > startDate ? { startDate, endDate } : { startDate };
}

/** "04 Dec 2026 - 20:00" option values from Connexin Live's booking menu. */
export function parsePerformances(html: string): { date: string; time: string }[] {
  const seen = new Set<string>();
  const out: { date: string; time: string }[] = [];
  for (const m of html.matchAll(/<option[^>]*>\s*(\d{1,2} [A-Za-z]{3,9} 20\d\d) - (\d{2}:\d{2})\s*<\/option>/g)) {
    const range = parseDateRange(m[1]);
    const key = `${range?.startDate} ${m[2]}`;
    if (!range || seen.has(key)) continue;
    seen.add(key);
    out.push({ date: range.startDate, time: m[2] });
  }
  return out.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
}

export function to24h(value: string): string {
  const m = value.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
  if (!m) return "";
  let hour = Number(m[1]);
  const suffix = m[3]?.toLowerCase();
  if (suffix === "pm" && hour < 12) hour += 12;
  if (suffix === "am" && hour === 12) hour = 0;
  return `${String(hour).padStart(2, "0")}:${m[2]}`;
}

const COMEDY =
  /\b(comedy|comedian|stand-?up|lol comedy|improv|bill bailey|al murray|jack whitehall|jimmy carr|romesh ranganathan|john bishop|joe lycett|paddy mcguinness|tom allen|alan carr|chris mccausland|sophie mccartney|kevin bloody wilson|kevin bridges|peter kay|phil wang|sam campbell|jonathan pie|georgie carroll|sarah millican|jason manford|alan davies|michael starring ben|horne section|ross noble|milton jones|russell howard|dara o ?briain|rhod gilbert|micky flanagan|greg davies|nish kumar|josh widdicombe)\b/i;
const SPORT = /\b(darts|boxing(?! day)|snooker|wrestling|strap season|promotions:|tommy coyle|cage|mma|fight night|basketball)\b/i;
const FAMILY =
  /\b(on ice|pantomime|panto|cbeebies|jurassic|disney|bluey|paw patrol|family|children'?s|kids|party 101|card show|home alone|santa|nutcracker|peter pan)\b/i;
const THEATRE =
  /\b(musical|murder trial|benidorm|only fools|ballet|uncanny|play\b|drama|dreamboys|here come the boys|dance experience)\b/i;
const COMMUNITY = /\b(expo|conference|venue tour|tea dance|careers fair|graduation)\b/i;

/** One set of rules, used by the importer and anywhere else that needs to place an event. */
export function categoriseEvent(title: string, fallback = "Music"): string {
  if (COMEDY.test(title)) return "Comedy";
  if (SPORT.test(title)) return "Sport";
  if (COMMUNITY.test(title)) return "Community";
  if (/\blighthouse family\b/i.test(title)) return "Music";
  if (/\bdeath in the family\b/i.test(title)) return "Theatre";
  if (FAMILY.test(title)) return "Family";
  if (THEATRE.test(title)) return "Theatre";
  if (/\b(organ|orchestra|concert|tribute|carols|choir|symphony|philharmonic)\b/i.test(title)) return "Music";
  return fallback;
}

export function longDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
}

/** Short factual copy built only from what the venue publishes for that event. */
export function describeEvent(input: {
  title: string; venue: string; startDate: string; endDate?: string; startTime?: string;
  doors?: string; end?: string; performances?: number; genre?: string; price?: string;
}): string {
  const when = input.endDate
    ? `from ${longDate(input.startDate)} to ${longDate(input.endDate)}`
    : `on ${longDate(input.startDate)}`;
  const first = `${input.title} is at ${input.venue} ${when}.`;
  const details: string[] = [];
  if (input.performances && input.performances > 1) {
    details.push(`There are ${input.performances} performances${input.startTime ? `, the first at ${input.startTime}` : ""}.`);
  } else if (input.startTime) {
    details.push(
      `It starts at ${input.startTime}${input.doors ? `, with doors at ${input.doors}` : ""}${input.end ? ` and an approximate finish of ${input.end}` : ""}.`,
    );
  }
  if (input.price) details.push(`Tickets start from ${input.price}.`);
  details.push(`Check ${input.venue}'s own page for availability and any late changes before you travel.`);
  return `${first}\n\n${details.join(" ")}`;
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};
const WEEKDAY_INDEX: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

/**
 * Some venues print "Fri 15 January" without a year. The weekday settles it: take the year,
 * within the next eighteen months or the last six, in which that date falls on that day.
 */
export function dateWithoutYear(text: string, today: string): string | null {
  const m = text.toLowerCase().match(/\b(mon|tue|wed|thu|fri|sat|sun)\w*\s+(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})/);
  if (!m || !(m[3] in MONTH_INDEX)) return null;
  const weekday = WEEKDAY_INDEX[m[1]];
  const day = Number(m[2]);
  const month = MONTH_INDEX[m[3]];
  const start = Number(today.slice(0, 4));
  const earliest = new Date(`${today}T12:00:00Z`);
  earliest.setUTCMonth(earliest.getUTCMonth() - 6);
  for (const year of [start, start + 1, start - 1]) {
    const date = new Date(Date.UTC(year, month, day, 12));
    if (date.getUTCMonth() !== month || date.getUTCDay() !== weekday) continue;
    const latest = new Date(`${today}T12:00:00Z`);
    latest.setUTCMonth(latest.getUTCMonth() + 18);
    if (date >= earliest && date <= latest) return date.toISOString().slice(0, 10);
  }
  return null;
}

/** "Thu 28 January - Sat 20 February" → both ends, each with its own year. */
export function rangeWithoutYear(text: string, today: string): { startDate: string; endDate?: string } | null {
  const [from, to] = text.split(/\s[-–]\s/);
  const startDate = dateWithoutYear(from ?? "", today);
  if (!startDate) return null;
  const endDate = to ? dateWithoutYear(to, today) : null;
  return endDate && endDate > startDate ? { startDate, endDate } : { startDate };
}
