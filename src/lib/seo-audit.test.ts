import { expect, test } from "bun:test";
import { auditHtml, sitemapUrls } from "./seo-audit";

const O = "https://www.hunow.co.uk";
const page = (head: string, main: string) =>
  `<html lang="en"><head><meta name="viewport" content="width=device-width">${head}</head><body><main>${main}</main></body></html>`;
const goodHead = `<title>Best Pubs in Hull: Old Town and the Avenues</title><meta name="description" content="Where to drink in Hull, from historic Old Town pubs to craft beer bars on the Avenues, with addresses and what to order."><link rel="canonical" href="${O}/pubs/x"><meta property="og:image" content="${O}/a.jpg"><script type="application/ld+json">{"@type":"Article"}</script>`;

test("a well-formed page passes", () => {
  const a = auditHtml(`${O}/pubs/x`, 200, page(goodHead, `<h1>Pubs</h1><img src="/a.jpg" alt="Bar"><a href="/places/y">Y</a>`), 300, O);
  expect(a.issues).toEqual([]);
  expect(a.internalLinks).toEqual([`${O}/places/y`]);
});

test("flags missing basics", () => {
  const a = auditHtml(`${O}/x`, 200, `<html><head><title>Hi</title></head><body><main><h1>a</h1><h1>b</h1><img src="a.jpg" loading="lazy"></main></body></html>`, 2500, O);
  const checks = a.issues.map((i) => i.check);
  for (const c of ["Description", "Canonical", "Mobile", "H1", "Image alt text", "Hero image", "Slow response", "Title"]) expect(checks).toContain(c);
});

test("noindex pages don't need a canonical", () => {
  const a = auditHtml(`${O}/x`, 200, page(`<title>Fixtures for Hull FC this season</title><meta name="robots" content="noindex,follow"><meta name="description" content="${"x".repeat(80)}">`, "<h1>x</h1>"), 100, O);
  expect(a.noindex).toBe(true);
  expect(a.issues.map((i) => i.check)).not.toContain("Canonical");
});

test("reads sitemap URLs", () => {
  expect(sitemapUrls(`<urlset><url><loc>${O}/a</loc></url><url><loc>${O}/b?x=1&amp;y=2</loc></url></urlset>`)).toEqual([`${O}/a`, `${O}/b?x=1&y=2`]);
});

import { img, imgSrcSet } from "@/data/seed";
test("self-hosted photos have a phone and a desktop size", () => {
  expect(img("/img/east-park-abc123-1280.webp", 400)).toBe("/img/east-park-abc123-500.webp");
  expect(img("/img/east-park-abc123-1280.webp", 1600)).toBe("/img/east-park-abc123-1280.webp");
  expect(imgSrcSet("/img/east-park-abc123-1280.webp", [400, 800])).toBe("/img/east-park-abc123-500.webp 500w, /img/east-park-abc123-800.webp 800w, /img/east-park-abc123-1280.webp 1280w");
});
