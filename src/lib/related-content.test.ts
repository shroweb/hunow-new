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
