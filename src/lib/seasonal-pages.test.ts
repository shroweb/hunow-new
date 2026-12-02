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

test("homepage controls", async () => {
  const { curateHomeStories } = await import("./home-curation");
  const a = (id: string, slug: string, publishedAt: string, extra = {}) =>
    ({ id, slug, title: id, status: "published", publishedAt, featuredImage: id, ...extra }) as any;
  const list = [a("fair", "hull-fair-food", "2026-09-01"), a("xmas", "christmas-guide", "2026-11-01"), a("roast", "sunday-roasts", "2026-10-01"), a("old", "walks", "2026-01-01")];
  const today = "2026-12-02";
  const auto = curateHomeStories(list, {}, today);
  expect(auto.lead?.id).toBe("xmas");
  expect([auto.lead, ...auto.side].some((s) => s?.id === "fair")).toBe(false);
  const chosen = curateHomeStories(list, { home_lead_article_id: "old", home_pinned_article_ids: "fair" }, today);
  expect(chosen.lead?.id).toBe("old");
  expect(chosen.side[0].id).toBe("fair");
  const off = curateHomeStories(list, { home_seasons: JSON.stringify({ christmas: { mode: "off" } }) }, today);
  expect([off.lead, ...off.side].some((s) => s?.id === "xmas")).toBe(false);
  const hidden = curateHomeStories([...list.slice(0, 3), a("old", "walks", "2026-01-01", { hideFromHome: true })], { home_lead_article_id: "old" }, today);
  expect(hidden.lead?.id).not.toBe("old");
});
