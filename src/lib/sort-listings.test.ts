import { describe, expect, test } from "bun:test";
import { sortListings } from "./sort-listings";
import { isComingSoon } from "./hours";
import type { Listing } from "@/types";

const l = (name: string, extra: Partial<Listing> = {}) =>
  ({ id: name, name, slug: name, category: "Cafes", area: "Old Town", openingHours: "", ...extra }) as Listing;

describe("sortListings", () => {
  test("A–Z ignores a leading 'The'", () => {
    const out = sortListings([l("The Zebra"), l("Apple"), l("The Bell")], "az").map((x) => x.name);
    expect(out).toEqual(["Apple", "The Bell", "The Zebra"]);
  });
  test("Recommended puts featured places first", () => {
    const out = sortListings([l("A"), l("B", { isFeatured: true })], "recommended").map((x) => x.name);
    expect(out[0]).toBe("B");
  });
});

describe("isComingSoon", () => {
  test("matches only hours that start with 'Coming soon'", () => {
    expect(isComingSoon({ openingHours: "Coming soon · dates TBC" })).toBe(true);
    expect(isComingSoon({ openingHours: "  coming soon" })).toBe(true);
    expect(isComingSoon({ openingHours: "Mon–Fri 9–5 (new menu coming soon)" })).toBe(false);
  });
});
