import { createHash } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const trackAnalyticsEvent = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      eventType: z.string().min(1).max(60),
      path: z.string().max(300).optional(),
      label: z.string().max(300).optional(),
      referrer: z.string().max(200).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/start-server-core");
    const request = getRequest();
    const agent = request?.headers.get("user-agent") ?? "";
    // Crawlers and automated browsers aren't readers
    if (!agent || BOTS.test(agent)) return { ok: true, skipped: true };
    const { getClientIp } = await import("./rate-limit.server");
    const { recordAnalyticsEvent } = await import("./db.server");
    return recordAnalyticsEvent({
      ...data,
      visitor: dailyVisitorId(request ? getClientIp(request) : "", agent),
      referrer: cleanReferrer(data.referrer),
    });
  });

const BOTS =
  /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|pagespeed|gtmetrix|python|curl|wget|axios|node-fetch|go-http|java\/|facebookexternalhit|embedly|quora|whatsapp|telegram|discord|slack/i;

/**
 * Counts unique visitors without cookies or anything stored on the device: a hash of the
 * address and browser with a key that changes every day, so a visitor can't be followed
 * from one day to the next.
 */
function dailyVisitorId(ip: string, agent: string): string {
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const secret = process.env.ANALYTICS_SALT || process.env.DATABASE_URL || "hunow";
  return createHash("sha256").update(`${secret}|${day}|${ip}|${agent}`).digest("hex").slice(0, 20);
}

/** Only the website a visit came from, never the full address. */
function cleanReferrer(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const host = new URL(raw).hostname.replace(/^www\./, "").toLowerCase();
    if (!host || host.endsWith("hunow.co.uk") || host === "localhost") return undefined;
    if (/(^|\.)google\./.test(host)) return "google";
    if (/(^|\.)bing\.com$/.test(host)) return "bing";
    if (/(^|\.)(facebook\.com|fb\.com|l\.facebook\.com|m\.facebook\.com)$/.test(host)) return "facebook";
    if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
    if (/(^|\.)(t\.co|twitter\.com|x\.com)$/.test(host)) return "x";
    if (/duckduckgo\.com$/.test(host)) return "duckduckgo";
    return host;
  } catch {
    return undefined;
  }
}

export const getAdminAnalytics = createServerFn({ method: "GET" })
  .inputValidator(z.object({ days: z.number().optional() }))
  .handler(async ({ data }) => {
    const { requireAdmin } = await import("./auth.server");
    const { getAnalyticsSummary } = await import("./db.server");
    await requireAdmin();
    return getAnalyticsSummary(data.days);
  });

/** Article ids in order of real page views over the last 30 days. */
export const getMostReadArticles = createServerFn({ method: "GET" }).handler(async () => {
  const { getMostReadArticleIds } = await import("./db.server");
  return getMostReadArticleIds();
});
