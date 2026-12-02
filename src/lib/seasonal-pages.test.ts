import { expect, test } from "bun:test";
import { SEASONAL_PAGES, currentWindow, rangeLabel, seasonalPagesInSeason } from "./seasonal-pages";

test("labels", () => {
  expect(rangeLabel("2027-01-01", "2027-01-31")).toBe("January 2027");
  expect(rangeLabel("2027-02-12", "2027-02-14")).toBe("12–14 February 2027");
  expect(rangeLabel("2027-03-20", "2027-04-04")).toBe("20 Mar–4 Apr 2027");
});

test("pages appear six weeks ahead and drop away afterwards", () => {
  const names = (d: string) => seasonalPagesInSeason(d).map((p) => p.slug);
  expect(names("2026-12-02")).toEqual(["things-to-do-in-hull-in-january"]);
  expect(names("2027-01-10")).toContain("valentines-day-in-hull");
  const easter = SEASONAL_PAGES.find((p) => p.slug === "easter-in-hull")!;
  expect(currentWindow(easter, "2027-04-05")).toBeUndefined();
});
