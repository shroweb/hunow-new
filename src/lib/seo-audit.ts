// Checks one live page's HTML for the SEO basics. Pure, so it can be tested without the network.

export type SeoLevel = "error" | "warning";
export type SeoIssue = { level: SeoLevel; check: string; detail: string };
export type PageAudit = {
  url: string;
  status: number;
  ms: number;
  kb: number;
  title: string;
  noindex: boolean;
  issues: SeoIssue[];
  internalLinks: string[];
};

const attr = (tag: string, name: string) =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*"([^"]*)"`, "i"))?.[1] ?? tag.match(new RegExp(`\\s${name}\\s*=\\s*'([^']*)'`, "i"))?.[1];

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

function metaContent(html: string, key: string) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if ((attr(tag, "name") ?? attr(tag, "property"))?.toLowerCase() === key) return decode(attr(tag, "content") ?? "");
  }
  return undefined;
}

export function auditHtml(url: string, status: number, html: string, ms: number, origin: string): PageAudit {
  const issues: SeoIssue[] = [];
  const err = (check: string, detail: string) => issues.push({ level: "error", check, detail });
  const warn = (check: string, detail: string) => issues.push({ level: "warning", check, detail });
  const kb = Math.round(new TextEncoder().encode(html).length / 1024);
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  const robots = metaContent(html, "robots") ?? "";
  const noindex = /noindex/i.test(robots);

  if (status !== 200) err("Status", `Returned HTTP ${status}`);
  if (ms > 2000) warn("Slow response", `Server took ${(ms / 1000).toFixed(1)}s (aim for under 1s)`);
  if (kb > 600) warn("Heavy HTML", `${kb} KB of HTML`);

  if (!title) err("Title", "No <title>");
  else if (title.length > 70) warn("Title", `${title.length} characters; Google cuts off around 60, more so on phones`);
  else if (title.length < 15) warn("Title", `Only ${title.length} characters`);

  const description = metaContent(html, "description");
  if (!description) err("Description", "No meta description");
  else if (description.length > 170) warn("Description", `${description.length} characters (aim for 70–160)`);
  else if (description.length < 50) warn("Description", `Only ${description.length} characters`);

  const canonicalTag = (html.match(/<link\b[^>]*>/gi) ?? []).find((t) => attr(t, "rel")?.toLowerCase() === "canonical");
  const canonical = canonicalTag ? decode(attr(canonicalTag, "href") ?? "") : "";
  if (!canonical && !noindex) err("Canonical", "No canonical link");
  else if (canonical && !noindex) {
    const strip = (u: string) => u.replace(/[?#].*$/, "").replace(/\/$/, "");
    if (!canonical.startsWith("https://")) warn("Canonical", `Not an absolute https URL: ${canonical}`);
    else if (strip(canonical) !== strip(url)) warn("Canonical", `Points elsewhere: ${canonical}`);
  }

  if (!/<meta[^>]+name=["']viewport["']/i.test(html)) err("Mobile", "No viewport meta tag");
  if (!/<html[^>]+lang=/i.test(html)) warn("Language", "No lang attribute on <html>");

  const main = html.match(/<main\b[\s\S]*<\/main>/i)?.[0] ?? html;
  const h1s = main.match(/<h1\b/gi)?.length ?? 0;
  if (h1s === 0) err("H1", "No H1 heading");
  else if (h1s > 1) warn("H1", `${h1s} H1 headings`);

  if (!metaContent(html, "og:image")) warn("Social image", "No og:image, so shares show no picture");

  const ldBlocks = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (!ldBlocks.length && !noindex) warn("Structured data", "No JSON-LD schema");
  for (const [, body] of ldBlocks) {
    try {
      JSON.parse(body);
    } catch {
      err("Structured data", "A JSON-LD block does not parse");
    }
  }

  const imgs = main.match(/<img\b[^>]*>/gi) ?? [];
  const noAlt = imgs.filter((t) => attr(t, "alt") === undefined).length;
  if (noAlt) warn("Image alt text", `${noAlt} image${noAlt > 1 ? "s" : ""} without alt text`);
  const first = imgs[0];
  if (first && attr(first, "loading") === "lazy") {
    warn("Hero image", "The first image is lazy-loaded, which slows the main content on phones");
  }
  const preloadsImage = (html.match(/<link\b[^>]*>/gi) ?? []).some(
    (t) => attr(t, "rel") === "preload" && attr(t, "as") === "image" && !/logo/i.test(attr(t, "href") ?? ""),
  );
  if (first && /fetchpriority="high"/i.test(first) && !preloadsImage) {
    warn("Hero image", "Main image is not preloaded, so phones find it late");
  }

  if (/(src|href)="http:\/\//i.test(main)) warn("Mixed content", "Links or images over http://");

  const internalLinks = new Set<string>();
  for (const tag of main.match(/<a\b[^>]*>/gi) ?? []) {
    const href = attr(tag, "href");
    if (!href) continue;
    const abs = href.startsWith("/") && !href.startsWith("//") ? origin + href : href.startsWith(origin) ? href : "";
    if (abs) internalLinks.add(decode(abs).replace(/#.*$/, ""));
  }

  return { url, status, ms, kb, title, noindex, issues, internalLinks: [...internalLinks] };
}

/** URLs listed in a sitemap. */
export function sitemapUrls(xml: string) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => decode(m[1]));
}
