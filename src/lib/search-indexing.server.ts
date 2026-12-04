import { submitUrlsToIndexNow } from "./indexnow";

export const SITE_ORIGIN = "https://www.hunow.co.uk";
const GSC_DEFAULT_SITE_URL = `${SITE_ORIGIN}/`;
const DEFAULT_FEEDS = [
  `${SITE_ORIGIN}/sitemap.xml`,
  `${SITE_ORIGIN}/feed.articles.rss`,
  `${SITE_ORIGIN}/feed.events.rss`,
];

async function getGoogleOAuthAccessToken(): Promise<string | null> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) return null;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    console.warn(`[search-indexing] Google OAuth token refresh failed (${res.status}):`, body);
    return null;
  }

  const data = (await res.json()) as { access_token?: string };
  return data.access_token ?? null;
}

export async function submitGoogleSearchConsoleSitemaps(
  feeds: string[] = DEFAULT_FEEDS,
): Promise<{
  configured: boolean;
  submitted: string[];
  failed: Array<{ feed: string; status: number; body: string }>;
}> {
  const token = await getGoogleOAuthAccessToken();
  if (!token) {
    return { configured: false, submitted: [], failed: [] };
  }

  const siteUrl = process.env.GSC_SITE_URL || GSC_DEFAULT_SITE_URL;
  const submitted: string[] = [];
  const failed: Array<{ feed: string; status: number; body: string }> = [];

  for (const feed of feeds) {
    try {
      const endpoint = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(
        siteUrl,
      )}/sitemaps/${encodeURIComponent(feed)}`;
      const res = await fetch(endpoint, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        submitted.push(feed);
      } else {
        const body = await res.text().catch(() => "");
        failed.push({ feed, status: res.status, body });
      }
    } catch (err) {
      failed.push({ feed, status: 0, body: String(err) });
    }
  }

  return { configured: true, submitted, failed };
}

export async function notifySearchEngines(
  urls: string[],
  options?: { feeds?: string[] },
) {
  const uniqueUrls = Array.from(
    new Set(
      urls
        .filter(Boolean)
        .map((u) => (u.startsWith("http") ? u : `${SITE_ORIGIN}${u.startsWith("/") ? u : `/${u}`}`)),
    ),
  );

  const [indexNow, google] = await Promise.all([
    uniqueUrls.length
      ? submitUrlsToIndexNow(uniqueUrls)
      : Promise.resolve({ success: true, count: 0 }),
    submitGoogleSearchConsoleSitemaps(options?.feeds ?? DEFAULT_FEEDS),
  ]);

  return { urls: uniqueUrls, indexNow, google };
}

/**
 * Sends the notifications after the response has gone, so saving in admin isn't held up.
 * On Vercel the function is kept alive until they finish; elsewhere they just run on.
 */
export function notifySearchEnginesInBackground(urls: string[], options?: { feeds?: string[] }) {
  const work = notifySearchEnginesSafe(urls, options).then((r) => {
    if (r && (!r.indexNow.success || r.google.failed.length || (r.google.configured === false))) {
      console.warn("[search-indexing]", JSON.stringify({
        urls: r.urls.length,
        indexNow: "status" in r.indexNow ? r.indexNow.status : r.indexNow.success,
        googleConfigured: r.google.configured,
        googleFailed: r.google.failed.map((f) => `${f.status} ${f.feed}`),
      }));
    }
  });
  const ctx = (globalThis as Record<symbol, { get?: () => { waitUntil?: (p: Promise<unknown>) => void } } | undefined>)[
    Symbol.for("@vercel/request-context")
  ]?.get?.();
  ctx?.waitUntil?.(work);
}

/**
 * Safe wrapper for publish hooks — never throws or blocks content saves.
 */
export async function notifySearchEnginesSafe(
  urls: string[],
  options?: { feeds?: string[] },
) {
  try {
    return await notifySearchEngines(urls, options);
  } catch (err) {
    console.warn("[search-indexing] notification warning:", err);
    return null;
  }
}
