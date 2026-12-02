import { describe, expect, test } from "bun:test";
import { categoriseEvent, decodeEntities, parseDateRange, parsePerformances, to24h } from "./event-parse";
import { formatEventTitle } from "./dedupe.server";
import { isInSeason } from "../seasons";

describe("venue dates", () => {
  const cases: [string, string, string | undefined][] = [
    ["THURSDAY, 3 DECEMBER 2026", "2026-12-03", undefined],
    ["SUNDAY, 17TH JANUARY 2027", "2027-01-17", undefined],
    ["FRIDAY 18TH TO SUNDAY 20TH DECEMBER 2026", "2026-12-18", "2026-12-20"],
    ["SATURDAY 3 & SUNDAY 4 APRIL 2027", "2027-04-03", "2027-04-04"],
    ["SATURDAY 3 &amp; SUNDAY 4 APRIL 2027", "2027-04-03", "2027-04-04"],
    ["THURSDAY, 4 TO FRIDAY, 5 NOVEMBER 2027", "2027-11-04", "2027-11-05"],
    ["TUESDAY 1ST TO SATURDAY 5TH FEBRUARY 2028", "2028-02-01", "2028-02-05"],
    ["10 Dec - 31 Dec 2026", "2026-12-10", "2026-12-31"],
    ["12 Dec - 23 Jan 2027", "2026-12-12", "2027-01-23"],
    ["27 Sep - 2 Oct 2027", "2027-09-27", "2027-10-02"],
  ];
  for (const [text, startDate, endDate] of cases) {
    test(text, () => expect(parseDateRange(text)).toEqual(endDate ? { startDate, endDate } : { startDate }));
  }
  test("never guesses", () => {
    expect(parseDateRange("Coming soon")).toBeNull();
    expect(parseDateRange("January 2027")).toBeNull();
    expect(parseDateRange("3 December")).toBeNull();
  });
});

test("reads performance times", () => {
  const html = `<option value="x">19 Dec 2026 - 13:30</option><option value="y">18 Dec 2026 - 19:00</option>`;
  expect(parsePerformances(html)).toEqual([
    { date: "2026-12-18", time: "19:00" },
    { date: "2026-12-19", time: "13:30" },
  ]);
  expect(to24h("12:15 AM")).toBe("00:15");
  expect(to24h("7:30 PM")).toBe("19:30");
});

test("categories", () => {
  expect(categoriseEvent("A Night at the Darts")).toBe("Sport");
  expect(categoriseEvent("Bill Bailey: Vaudevillean")).toBe("Comedy");
  expect(categoriseEvent("Snow White on Ice")).toBe("Family");
  expect(categoriseEvent("Lighthouse Family")).toBe("Music");
  expect(categoriseEvent("Kneecap")).toBe("Music");
});

test("titles", () => {
  expect(formatEventTitle("HOME ALONE IN CONCERT (PG)")).toBe("Home Alone in Concert (PG)");
  expect(formatEventTitle("PADDY MCGUINNESS")).toBe("Paddy McGuinness");
  expect(decodeEntities("Handel&#039;s Messiah &amp; more")).toBe("Handel's Messiah & more");
});

test("seasons", () => {
  expect(isInSeason("hull-fair-buses-2026", "2026-12-01")).toBe(false);
  expect(isInSeason("hull-fair-history", "2026-12-01")).toBe(false);
  expect(isInSeason("hull-fair-history", "2027-07-31")).toBe(false);
  expect(isInSeason("hull-fair-history", "2027-08-01")).toBe(true);
  expect(isInSeason("guide-to-parking-at-hull-fair", "2027-10-10")).toBe(true);
  expect(isInSeason("essential-guide-to-christmas-in-hull", "2026-12-01")).toBe(true);
  expect(isInSeason("brantingham-park-fireworks-2026", "2026-12-01")).toBe(false);
});

test("dates printed without a year", async () => {
  const { dateWithoutYear, rangeWithoutYear } = await import("./event-parse");
  expect(dateWithoutYear("Fri 15 January", "2026-12-02")).toBe("2027-01-15");
  expect(dateWithoutYear("Fri 25 September", "2026-12-02")).toBe("2026-09-25");
  expect(rangeWithoutYear("Fri 27 November - Sun 03 January", "2026-12-02")).toEqual({ startDate: "2026-11-27", endDate: "2027-01-03" });
  expect(dateWithoutYear("Mon 15 January", "2026-12-02")).toBeNull();
});
