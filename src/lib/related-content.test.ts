import { describe, expect, test } from "bun:test";
import { relatedForArticle } from "./related-content";
import type { Article } from "@/types";

const a = (id: string, extra: Partial<Article> = {}) =>
  ({ id, slug: id, title: `Hull ${id} guide`, excerpt: "", content: "", category: "Guides", tags: [], status: "published", ...extra }) as Article;

describe("relatedForArticle", () => {
  test("stories without a series still get related reads", () => {
    const out = relatedForArticle({ article: a("one"), articles: [a("one"), a("two"), a("three")], events: [], listings: [] });
    expect(out.articles.map((x) => x.id)).toEqual(["two", "three"]);
  });
  test("parts of the same series are left out", () => {
    const out = relatedForArticle({
      article: a("one", { series: "fair" }),
      articles: [a("two", { series: "fair" }), a("three")],
      events: [],
      listings: [],
    });
    expect(out.articles.map((x) => x.id)).toEqual(["three"]);
  });
});

import { pickNearbyEatDrink } from "./nearby";
import { isSportsFixture } from "./fixture-pages";

describe("pickNearbyEatDrink", () => {
  const l = (name: string, area: string) => ({ name, area }) as import("@/types").Listing;
  const all = [l("Far", "Kingswood"), l("Marina Bar", "Marina"), l("Old Town Cafe", "Old Town")];
  test("prefers the venue's area, then the walkable centre", () => {
    expect(pickNearbyEatDrink(all, "Marina", "").map((x) => x.name)).toEqual(["Marina Bar", "Old Town Cafe"]);
  });
  test("suggests nothing when the venue's area is unknown", () => {
    expect(pickNearbyEatDrink(all, undefined, "Beverley HU17 8AA")).toEqual([]);
  });
});

describe("isSportsFixture", () => {
  const e = (title: string, slug: string, tags: string[] = []) =>
    ({ id: slug, title, slug, tags, category: "Sport", status: "published" }) as import("@/types").EventItem;
  test("matches club fixtures but not concerts at City Hall", () => {
    expect(isSportsFixture(e("Hull Jets vs Deeside Dragons", "hull-jets-vs-deeside-dragons-2027-02-13", ["Hull Jets"]))).toBe(true);
    expect(isSportsFixture(e("SJM Concerts present Dynamo", "hull-city-hall-sjm-concerts-present-dynamo-2028-02-05"))).toBe(false);
  });
});
