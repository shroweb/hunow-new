import { expect, test } from "bun:test";
import { contentChecks } from "./content-health";

const ids = (checks: ReturnType<typeof contentChecks>, id: string) =>
  checks.find((c) => c.id === id)!.items.map((i) => i.id);

test("content checks find what needs fixing and skip what doesn't", () => {
  const post = (id: string, extra = {}) =>
    ({ id, title: id, status: "published", excerpt: "A summary that is comfortably long enough.", content: "word ".repeat(600), featuredImage: "x.jpg", category: "Guides", ...extra }) as any;
  const event = (id: string, extra = {}) =>
    ({ id, title: id, status: "published", startDate: "2026-12-10", startTime: "19:00", locationName: "Polar Bear", featuredImage: "e.jpg", isFree: true, ...extra }) as any;
  const place = (id: string, extra = {}) =>
    ({ id, name: id, description: "A proper description of the place that runs well past eighty characters in length.", featuredImage: "p.jpg", website: "https://x", latitude: 53.7, longitude: -0.3, openingHours: "9-5", category: "Pub", ...extra }) as any;

  const checks = contentChecks(
    [
      post("fine"),
      post("hidden", { seo: { noIndex: true }, excerpt: "" }),
      post("canonical", { seo: { canonicalUrl: "https://www.hunow.co.uk/guides/example" } }),
      post("override", { seo: { description: "An editorial description" }, excerpt: "" }),
      post("old", { title: "Best bars 2025" }),
      post("spans", { title: "New Year's Eve 2026/2027" }),
      post("history", { title: "Hull City of Culture 2017: What the Legacy Was" }),
      post("bare", { featuredImage: "", excerpt: "" }),
      post("draft", { status: "draft", featuredImage: "" }),
      post("late", { status: "scheduled", scheduledFor: "2026-12-01T09:00:00Z" }),
      post("credit", { featuredImage: "https://upload.wikimedia.org/a.jpg" }),
    ],
    [event("ok"), event("notime", { startTime: "" }), event("past", { startDate: "2026-11-01", featuredImage: "" }), event("paid", { isFree: false })],
    [place("ok"), place("nomap", { latitude: undefined, longitude: undefined }), place("nocontact", { website: "" })],
    "2026-12-04",
    new Date("2026-12-04T12:00:00Z"),
  );
  expect(ids(checks, "posts-old-year")).toEqual(["old"]);
  expect(ids(checks, "posts-no-image")).toEqual(["bare"]);
  expect(ids(checks, "posts-no-summary")).toEqual(["bare"]);
  expect(ids(checks, "posts-seo-indexing")).toEqual(["hidden"]);
  expect(ids(checks, "posts-seo-canonical")).toEqual(["canonical"]);
  expect(ids(checks, "events-seo-description")).toEqual(["ok", "notime", "paid"]);
  expect(ids(checks, "posts-overdue")).toEqual(["late"]);
  expect(ids(checks, "posts-no-credit")).toEqual(["credit"]);
  expect(ids(checks, "events-no-time")).toEqual(["notime"]);
  expect(ids(checks, "events-no-image")).toEqual([]);
  expect(ids(checks, "events-no-price")).toEqual(["paid"]);
  expect(ids(checks, "places-no-map")).toEqual(["nomap"]);
  expect(ids(checks, "places-no-contact")).toEqual(["nocontact"]);
});
