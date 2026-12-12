import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PageAudit } from "./seo-audit";

const ORIGIN = "https://www.hunow.co.uk";
const UA = "HUNOW-SEO-Check/1.0";

async function timedFetch(url: string, method = "GET") {
  const started = Date.now();
  const res = await fetch(url, { method, redirect: "manual", headers: { "user-agent": UA }, signal: AbortSignal.timeout(15000) });
  return { res, ms: Date.now() - started };
}

/** Site-wide checks, plus the URLs to audit page by page. */
export const seoSiteCheck = createServerFn({ method: "POST" }).handler(async () => {
  const { requireAdmin } = await import("./auth.server");
  await requireAdmin();
  const { sitemapUrls } = await import("./seo-audit");
  const problems: { level: "error" | "warning"; check: string; detail: string }[] = [];

  const robots = await fetch(`${ORIGIN}/robots.txt`, { headers: { "user-agent": UA } }).catch(() => null);
  const robotsText = robots?.ok ? await robots.text() : "";
  if (!robots?.ok) problems.push({ level: "error", check: "robots.txt", detail: `Not reachable (${robots?.status ?? "no response"})` });
  else {
    if (!/sitemap:/i.test(robotsText)) problems.push({ level: "warning", check: "robots.txt", detail: "Does not list the sitemap" });
    if (/^\s*disallow:\s*\/\s*$/im.test(robotsText)) problems.push({ level: "error", check: "robots.txt", detail: "Contains 'Disallow: /', which may block the whole site" });
  }

  const sitemap = await fetch(`${ORIGIN}/sitemap.xml`, { headers: { "user-agent": UA } }).catch(() => null);
  const urls = sitemap?.ok ? sitemapUrls(await sitemap.text()) : [];
  if (!sitemap?.ok) problems.push({ level: "error", check: "Sitemap", detail: `Not reachable (${sitemap?.status ?? "no response"})` });
  else if (!urls.length) problems.push({ level: "error", check: "Sitemap", detail: "Has no URLs" });

  const http = await fetch("http://hunow.co.uk/", { redirect: "manual" }).catch(() => null);
  if (http && ![301, 308].includes(http.status)) problems.push({ level: "warning", check: "HTTPS", detail: `http://hunow.co.uk returns ${http.status}, not a permanent redirect` });

  return { robotsOk: Boolean(robots?.ok), sitemapCount: urls.length, urls, problems };
});

/** Fetches up to 8 live pages and checks each one. */
export const seoAuditPages = createServerFn({ method: "POST" })
  .inputValidator(z.object({ urls: z.array(z.string().url()).max(8) }))
  .handler(async ({ data }): Promise<PageAudit[]> => {
    const { requireAdmin } = await import("./auth.server");
    await requireAdmin();
    const { auditHtml } = await import("./seo-audit");
    return Promise.all(
      data.urls
        .filter((u) => u.startsWith(ORIGIN))
        .map(async (url) => {
          try {
            const { res, ms } = await timedFetch(url);
            const html = res.status === 200 ? await res.text() : "";
            const audit = auditHtml(url, res.status, html, ms, ORIGIN);
            if (res.status >= 300 && res.status < 400) audit.issues = [{ level: "error", check: "Sitemap", detail: `Redirects to ${res.headers.get("location")}; list the final URL instead` }];
            return audit;
          } catch (e) {
            return { url, status: 0, ms: 0, kb: 0, title: "", noindex: false, internalLinks: [], issues: [{ level: "error" as const, check: "Status", detail: `Could not load: ${(e as Error).message}` }] };
          }
        }),
    );
  });

/** Checks internal links; returns the ones that don't work. */
export const seoCheckLinks = createServerFn({ method: "POST" })
  .inputValidator(z.object({ urls: z.array(z.string().url()).max(40) }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./auth.server");
    await requireAdmin();
    const results = await Promise.all(
      data.urls
        .filter((u) => u.startsWith(ORIGIN))
        .map(async (url) => {
          try {
            const { res } = await timedFetch(url, "HEAD");
            return { url, status: res.status, location: res.headers.get("location") ?? undefined };
          } catch {
            return { url, status: 0 };
          }
        }),
    );
    return results.filter((r) => r.status !== 200);
  });

/** Google's mobile PageSpeed test for one URL. Set PAGESPEED_API_KEY for reliable quota. */
export const seoPageSpeed = createServerFn({ method: "POST" })
  .inputValidator(z.object({ url: z.string().url() }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./auth.server");
    await requireAdmin();
    const key = process.env.PAGESPEED_API_KEY;
    const api = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(data.url)}&strategy=mobile&category=performance${key ? `&key=${key}` : ""}`;
    const res = await fetch(api, { signal: AbortSignal.timeout(60000) }).catch(() => null);
    if (!res?.ok) {
      return { error: res?.status === 429 || res?.status === 403 ? "Google's free quota is used up. Add a PAGESPEED_API_KEY in Vercel to run this reliably." : `PageSpeed failed (${res?.status ?? "no response"})` };
    }
    const json: any = await res.json();
    const a = json.lighthouseResult?.audits ?? {};
    const field = json.loadingExperience?.metrics ?? {};
    return {
      score: Math.round((json.lighthouseResult?.categories?.performance?.score ?? 0) * 100),
      lcp: a["largest-contentful-paint"]?.displayValue as string | undefined,
      cls: a["cumulative-layout-shift"]?.displayValue as string | undefined,
      tbt: a["total-blocking-time"]?.displayValue as string | undefined,
      realUsers: (field.LARGEST_CONTENTFUL_PAINT_MS?.category as string | undefined) ?? null,
    };
  });
