import { createFileRoute } from "@tanstack/react-router";
import { articlePath } from "@/lib/taxonomy";
import { notifySearchEngines, SITE_ORIGIN } from "@/lib/search-indexing.server";

/** Only an admin (signed in) or the cron job (CRON_SECRET) may send pages to the search engines */
async function allowed(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") === `Bearer ${secret}`) return true;
  const { currentUser } = await import("@/lib/auth.server");
  const user = await currentUser().catch(() => null);
  return user?.role === "admin";
}

export const Route = createFileRoute("/api/indexnow")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!(await allowed(request))) return new Response("Unauthorized", { status: 401 });
        try {
          const { getDatabaseStore } = await import("@/lib/db.server");
          const store = await getDatabaseStore().catch(() => null);
          const articles = (store?.articles ?? []).filter(
            (a) => !a.seo?.noIndex && a.status === "published",
          );
          const events = (store?.events ?? []).filter((e) => e.status === "published");
          const listings = (store?.listings ?? []).filter(
            (l) => (!l.status || l.status === "published") && !l.seo?.noIndex,
          );

          const urls = [
            `${SITE_ORIGIN}/`,
            `${SITE_ORIGIN}/hull-fair`,
            `${SITE_ORIGIN}/humber-street-sesh`,
            `${SITE_ORIGIN}/freedom-festival`,
            `${SITE_ORIGIN}/christmas-lights-switch-on`,
            `${SITE_ORIGIN}/hull-pride`,
            `${SITE_ORIGIN}/whats-on`,
            `${SITE_ORIGIN}/stories`,
            `${SITE_ORIGIN}/places`,
            `${SITE_ORIGIN}/offers`,
            ...articles.map((a) => `${SITE_ORIGIN}${articlePath(a)}`),
            ...events.map((e) => `${SITE_ORIGIN}/events/${e.slug}`),
            ...listings.map((l) => `${SITE_ORIGIN}/places/${l.slug}`),
          ];

          const result = await notifySearchEngines(urls);
          return new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err) {
          return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
        }
      },
      POST: async ({ request }) => {
        if (!(await allowed(request))) return new Response("Unauthorized", { status: 401 });
        try {
          const body = await request.json();
          // Our own pages only
          const urls = (Array.isArray(body.urls) ? body.urls : [])
            .filter((u: unknown): u is string => typeof u === "string")
            .filter((u: string) => u.startsWith("/") || u.startsWith(`${SITE_ORIGIN}/`))
            .slice(0, 1000);
          const result = await notifySearchEngines(urls);
          return new Response(JSON.stringify(result), {
            headers: { "Content-Type": "application/json" },
          });
        } catch (err) {
          return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
        }
      },
    },
  },
});
