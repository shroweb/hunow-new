import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { VISIBLE_NAV_SECTIONS } from "@/lib/nav";
import {
  TAXONOMIES,
  articleMatchesTaxonomy,
  articlePath,
  eventMatchesTaxonomy,
  listingMatchesTaxonomy,
  sectionHref,
} from "@/lib/taxonomy";
import { AUTHORS, authorSlug } from "@/lib/authors";
import { isSportsFixture } from "@/lib/fixture-pages";
import { AREA_IMAGES } from "@/lib/area-images";

const BASE_URL = "https://www.hunow.co.uk";

interface SitemapEntry {
  path: string;
  lastmod?: string;
  changefreq?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: string;
}

function today() {
  return new Date().toISOString().split("T")[0];
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const { getDatabaseStore } = await import("@/lib/db.server");
        const store = await getDatabaseStore().catch(() => null);
        const articles = (store?.articles ?? []).filter((a) => !a.seo?.noIndex);
        const events = store?.events ?? [];
        const collections = store?.collections ?? [];
        const entries: SitemapEntry[] = [];

        // Static pages
        entries.push({ path: "/", changefreq: "weekly", priority: "1.0", lastmod: today() });
        entries.push({
          path: "/hull-fair",
          changefreq: "daily",
          priority: "1.0",
          lastmod: today(),
        });
        entries.push({
          path: "/humber-street-sesh",
          changefreq: "weekly",
          priority: "0.9",
          lastmod: today(),
        });
        entries.push({
          path: "/freedom-festival",
          changefreq: "weekly",
          priority: "0.9",
          lastmod: today(),
        });
        entries.push({
          path: "/christmas-lights-switch-on",
          changefreq: "weekly",
          priority: "1.0",
          lastmod: today(),
        });
        entries.push({
          path: "/hull-pride",
          changefreq: "weekly",
          priority: "0.9",
          lastmod: today(),
        });
        entries.push({ path: "/whats-on", changefreq: "daily", priority: "0.9", lastmod: today() });
        entries.push({ path: "/whats-on-this-weekend", changefreq: "daily", priority: "0.9", lastmod: today() });
        entries.push({ path: "/venues", changefreq: "weekly", priority: "0.7", lastmod: today() });
        {
          const { SEASONAL_PAGES, currentWindow } = await import("@/lib/seasonal-pages");
          for (const page of SEASONAL_PAGES) {
            if (currentWindow(page, today())) {
              entries.push({ path: `/${page.slug}`, changefreq: "daily", priority: "0.8", lastmod: today() });
            }
          }
        }
        {
          const { VENUES, upcomingAtVenue } = await import("@/lib/venues");
          for (const venue of VENUES) {
            if (upcomingAtVenue(events, venue, today()).length) {
              entries.push({ path: `/venues/${venue.slug}`, changefreq: "daily", priority: "0.8", lastmod: today() });
            }
          }
        }
        entries.push({ path: "/stories", changefreq: "daily", priority: "0.9", lastmod: today() });
        entries.push({
          path: "/advertise",
          changefreq: "monthly",
          priority: "0.6",
          lastmod: today(),
        });
        entries.push({ path: "/submit", changefreq: "monthly", priority: "0.6", lastmod: today() });
        entries.push({ path: "/about", changefreq: "monthly", priority: "0.7", lastmod: today() });
        entries.push({ path: "/open-now", changefreq: "daily", priority: "0.8", lastmod: today() });
        entries.push({ path: "/vue-hull-cinema-times", changefreq: "daily", priority: "0.7", lastmod: today() });
        entries.push({ path: "/areas", changefreq: "weekly", priority: "0.7", lastmod: today() });
        entries.push({ path: "/series", changefreq: "weekly", priority: "0.6", lastmod: today() });
        entries.push({
          path: "/newsletter",
          changefreq: "monthly",
          priority: "0.6",
          lastmod: today(),
        });
        entries.push({
          path: "/contact",
          changefreq: "monthly",
          priority: "0.5",
          lastmod: today(),
        });

        // Section pages (clean, deduplicated non-redirect canonical paths)
        const addedPaths = new Set<string>();
        for (const e of entries) {
          addedPaths.add(e.path);
        }

        const CANONICAL_SUB_PATHS: Record<string, string> = {
          "this-weekend": "/whats-on-this-weekend",
          venues: "/venues",
          "hull-fair": "/hull-fair",
          "hull-fireworks-2026": "/guides/hull-bonfire-night-fireworks-guide-2026",
          "humber-street-sesh": "/humber-street-sesh",
          "freedom-festival": "/freedom-festival",
          "christmas-lights-switch-on": "/christmas-lights-switch-on",
          "hull-pride": "/hull-pride",
          "hull-city": "/hull-city-fixtures",
          "hull-fc": "/hull-fc-fixtures",
          "hull-kr": "/hull-kr-fixtures",
          "hull-seahawks": "/hull-seahawks-fixtures",
          "hull-jets": "/hull-jets-fixtures",
        };

        for (const taxonomy of TAXONOMIES) {
          // /events redirects with 301 to /whats-on
          if (taxonomy.slug === "events") continue;
          // Empty sections are noindex until they have something in them
          const now = today();
          const hasContent =
            articles.some((a) => a.status === "published" && articleMatchesTaxonomy(a, taxonomy)) ||
            (store?.listings ?? []).some((l) => listingMatchesTaxonomy(l, taxonomy)) ||
            events.some(
              (e) =>
                e.status === "published" &&
                (e.endDate || e.startDate) >= now &&
                eventMatchesTaxonomy(e, taxonomy),
            );
          if (!hasContent) continue;
          const p = `/${taxonomy.slug}`;
          if (!addedPaths.has(p)) {
            addedPaths.add(p);
            entries.push({
              path: p,
              changefreq: "weekly",
              priority: "0.8",
              lastmod: today(),
            });
          }
        }

        for (const section of VISIBLE_NAV_SECTIONS) {
          const canonicalSection = sectionHref(section.slug);
          if (!addedPaths.has(canonicalSection)) {
            addedPaths.add(canonicalSection);
            entries.push({
              path: canonicalSection,
              changefreq: "weekly",
              priority: "0.8",
              lastmod: today(),
            });
          }
          for (const sub of section.subs) {
            // /c/<section>/<sub> URLs redirect or are thin, so only dedicated landing pages are listed
            const canonicalSub = CANONICAL_SUB_PATHS[sub.slug];
            if (canonicalSub && !addedPaths.has(canonicalSub)) {
              addedPaths.add(canonicalSub);
              entries.push({
                path: canonicalSub,
                changefreq: "weekly",
                priority: "0.7",
                lastmod: today(),
              });
            }
          }
        }

        // Published stories (live from DB)
        for (const article of articles) {
          const path = articlePath(article);
          if (article.status === "published" && !addedPaths.has(path)) {
            addedPaths.add(path);
            entries.push({
              path,
              changefreq: "weekly",
              priority: "0.8",
              lastmod: article.publishedAt,
            });
          }
        }

        // Published events (live from DB)
        // Keep upcoming events or featured/major recurring events to protect crawl equity
        const todayStr = today();
        for (const event of events) {
          if (event.status === "published" && !event.seo?.noIndex && !isSportsFixture(event)) {
            const isUpcoming = (event.endDate || event.startDate) >= todayStr;
            // Annual festival events (e.g. /events/hull-fair-2026) redirect to their hub pages
            const redirectsToHub = /^(hull-fair|humber-street-sesh|freedom-festival)-\d{4}$/.test(
              event.slug,
            );
            if (isUpcoming && !redirectsToHub) {
              entries.push({
                path: `/events/${event.slug}`,
                changefreq: "weekly",
                priority: "0.8",
                lastmod: event.startDate,
              });
            }
          }
        }

        if (!addedPaths.has("/places")) {
          addedPaths.add("/places");
          entries.push({ path: "/places", changefreq: "weekly", priority: "0.7", lastmod: today() });
          // Paginated /places pages are indexable (12 places a page), so list them too
          const publishedPlaces = (store?.listings ?? []).filter((l) => !l.status || l.status === "published").length;
          for (let page = 2; page <= Math.ceil(publishedPlaces / 12); page++) {
            const path = `/places?page=${page}`;
            addedPaths.add(path);
            entries.push({ path, changefreq: "weekly", priority: "0.4", lastmod: today() });
          }
        }
        // When each place was last edited, so Google knows which ones to look at again
        const placeUpdated = new Map<string, string>();
        try {
          const { getPool } = await import("@/lib/db.server");
          const rows = await getPool().query<{ id: string; updated_at: Date }>("select id, updated_at from listings");
          for (const r of rows.rows) placeUpdated.set(r.id, new Date(r.updated_at).toISOString().slice(0, 10));
        } catch {
          // The sitemap still works without dates
        }
        for (const listing of store?.listings ?? []) {
          if (listing.status && listing.status !== "published") continue;
          if (listing.seo?.noIndex || !listing.slug) continue;
          const path = `/places/${listing.slug}`;
          if (addedPaths.has(path)) continue;
          addedPaths.add(path);
          entries.push({ path, changefreq: "monthly", priority: "0.6", lastmod: placeUpdated.get(listing.id) });
        }

        // Area pages use canonical taxonomy slugs rather than inconsistent listing labels.
        for (const areaSlug of Object.keys(AREA_IMAGES)) {
          const path = `/areas/${areaSlug}`;
          const key = areaSlug.replace(/-/g, " ");
          const covered =
            (store?.listings ?? []).some((l) => (l.area || "").toLowerCase() === key) ||
            events.some(
              (e) =>
                e.status === "published" &&
                `${e.locationName} ${e.address}`.toLowerCase().includes(key),
            ) ||
            articles.some((a) => a.status === "published" && a.tags?.some((t) => t.toLowerCase() === key));
          if (covered && !addedPaths.has(path)) {
            addedPaths.add(path);
            entries.push({
              path,
              changefreq: "weekly",
              priority: "0.7",
              lastmod: today(),
            });
          }
        }

        // Author pages - only index genuine editorial staff with full biographies in AUTHORS registry
        const articleAuthors = [...new Set(articles.map((a) => a.author).filter(Boolean))];
        for (const author of articleAuthors) {
          const registered = AUTHORS[author];
          // Only include genuine human staff writers with biographical depth (exclude anonymous/placeholder "HU NOW" or ad-hoc authors)
          if (registered && registered.name !== "HU NOW" && registered.bio.length > 30) {
            entries.push({
              path: `/authors/${encodeURIComponent(authorSlug(author))}`,
              changefreq: "weekly",
              priority: "0.6",
            });
          }
        }

        // Tag pages are noindex (thin listings), so they are not listed

        // Series pages
        const seriesList = [...new Set(articles.map((a) => a.series).filter(Boolean))];
        for (const series of seriesList) {
          entries.push({
            path: `/series/${encodeURIComponent(series!.toLowerCase().replace(/\s+/g, "-"))}`,
            changefreq: "weekly",
            priority: "0.6",
          });
        }

        // Collection pages
        for (const collection of collections) {
          entries.push({
            path: `/collections/${collection.slug}`,
            changefreq: "weekly",
            priority: "0.7",
            lastmod: today(),
          });
        }

        const urls = entries.map((e) =>
          [
            `  <url>`,
            `    <loc>${BASE_URL}${e.path}</loc>`,
            e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : null,
            e.changefreq ? `    <changefreq>${e.changefreq}</changefreq>` : null,
            e.priority ? `    <priority>${e.priority}</priority>` : null,
            `  </url>`,
          ]
            .filter(Boolean)
            .join("\n"),
        );

        const xml = [
          `<?xml version="1.0" encoding="UTF-8"?>`,
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
          ...urls,
          `</urlset>`,
        ].join("\n");

        return new Response(xml, {
          headers: {
            "Content-Type": "application/xml",
            "Cache-Control": "public, max-age=60, s-maxage=60",
          },
        });
      },
    },
  },
});
