import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import { ArticleCard, ListingCard } from "@/components/cards";
import { PollWidget } from "@/components/PollWidget";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import { useStore } from "@/lib/store";
import { articlePath } from "@/lib/taxonomy";
import { img } from "@/data/seed";
import { formatFullDate, formatWeekday } from "@/lib/dates";
import { subscribeNewsletter } from "@/lib/public.functions";
import { buildSeoMeta } from "@/lib/seo-meta";
import { AREA_IMAGES } from "@/lib/area-images";

export const Route = createFileRoute("/")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const { getSettings } = await import("@/lib/settings.functions");
    const [store, settings] = await Promise.all([
      getStoreFromDatabase(),
      getSettings().catch(() => ({}) as Record<string, string>),
    ]);
    return {
      articles: store.articles,
      events: store.events,
      listings: store.listings,
      settings,
    };
  },
  head: () =>
    buildSeoMeta({
      title: "HU NOW — Hull's Independent Guide to Events, Food & Culture",
      description:
        "The independent guide to Kingston upon Hull and East Yorkshire. Live music, food and drink, cultural events, hidden gems, and local directories.",
      path: "/",
    }),
  component: Index,
});

// [1] Hull neighbourhood data for the areas strip
const HULL_AREAS = [
  { label: "Old Town", slug: "old-town", desc: "Medieval streets, the Deep, museums" },
  { label: "Marina", slug: "marina", desc: "Waterfront dining, nightlife, live music" },
  { label: "Hessle Road", slug: "hessle-road", desc: "Authentic Hull, fish heritage, pubs" },
  { label: "The Avenues", slug: "avenues", desc: "Cafés, independent shops, parks" },
  { label: "City Centre", slug: "city-centre", desc: "Shopping, bars, theatres, galleries" },
];

// [2] Category accent colours (mapped to CSS variables)
function decodeHtml(val?: string | null): string {
  if (!val) return "";
  return val
    .replace(/&#039;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

// Clean and truncate scraped event locations (e.g. removes scraped description paragraphs)
function cleanLocation(val?: string | null): string {
  if (!val) return "";
  const decoded = decodeHtml(val);
  const first = decoded.split(/[.\n]/)[0].trim();
  return first.length > 45 ? first.slice(0, 45) + "…" : first;
}

function Index() {
  const {
    articles: loaderArticles,
    events: loaderEvents,
    listings: loaderListings,
    settings,
  } = Route.useLoaderData();
  const [nlEmail, setNlEmail] = useState("");
  const [nlDone, setNlDone] = useState(false);
  const storeEvents = useStore((s) => s.events);
  const storeArticles = useStore((s) => s.articles);
  const storeListings = useStore((s) => s.listings);

  // Prioritize canonical server loader data for SSR and client hydration
  const allEvents = loaderEvents?.length ? loaderEvents : storeEvents;
  const allArticles = loaderArticles?.length ? loaderArticles : storeArticles;
  const allListingsData = loaderListings?.length ? loaderListings : storeListings;

  const today = todayIso();
  const publishedEvents = allEvents
    .filter((e) => e.status === "published" && (e.endDate || e.startDate) >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const events = publishedEvents.slice(0, 6);
  const articles = allArticles.filter((a) => a.status === "published");
  const listings = allListingsData.filter((l) => l.isFeatured).slice(0, 4);

  const featuredArticles = allArticles.filter((a) => a.isFeatured && a.status === "published");
  // Main story: the one chosen in admin (Articles → "Lead"), otherwise the newest featured article
  const chosenLead = articles.find((a) => a.id === settings?.home_lead_article_id);
  const primaryHeroArticle = chosenLead ?? featuredArticles[0] ?? articles[0];
  const publishedArticles = allArticles.filter((a) => a.status === "published");
  const sideArticles = publishedArticles.filter((a) => a.id !== primaryHeroArticle?.id).slice(0, 3);
  // Latest stories skips anything already shown in the front-page block
  const shownIds = new Set([primaryHeroArticle?.id, ...sideArticles.map((a) => a.id)]);
  const latestArticles = publishedArticles.filter((a) => !shownIds.has(a.id));

  // [3] Live date string for the hero masthead
  const liveDate = formatFullDate();

  return (
    <PublicLayout>
      {/* ── HERO: lead story ──────────────────────────────────────────────── */}
      {primaryHeroArticle && (
        <section className="on-dark bg-[#0B1424] text-white">
          <a
            href={articlePath(primaryHeroArticle)}
            className="group grid lg:grid-cols-12 lg:min-h-[min(720px,calc(100vh-84px))]"
          >
            <div className="order-2 lg:order-1 lg:col-span-6 xl:col-span-5 flex flex-col justify-between gap-10 px-4 sm:px-8 lg:pl-[max(clamp(1rem,3.4vw,3rem),calc((100vw-80rem)/2+3rem))] lg:pr-12 pt-8 pb-10 lg:py-12">
              <p className="text-[15px] text-white/70" suppressHydrationWarning>
                {liveDate}
              </p>
              <div>
                <div className="kicker mb-5">{primaryHeroArticle.category}</div>
                <h2 className="font-display-keep font-display uppercase text-[clamp(3.25rem,6.2vw,6.5rem)] leading-[0.9] mb-6 text-balance">
                  <span className="hl">{decodeHtml(primaryHeroArticle.title)}</span>
                </h2>
                <p className="text-lg md:text-xl text-white/80 leading-relaxed max-w-xl line-clamp-4">
                  {decodeHtml(primaryHeroArticle.excerpt)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
                <span className="btn-accent">
                  Read the story <ArrowRight className="size-4" />
                </span>
                <span className="text-[15px] text-white/70">
                  {primaryHeroArticle.author || "HU NOW"}
                  {primaryHeroArticle.readingMinutes
                    ? `, ${primaryHeroArticle.readingMinutes} min read`
                    : ""}
                </span>
              </div>
            </div>
            <div className="order-1 lg:order-2 lg:col-span-6 xl:col-span-7 relative aspect-[3/2] lg:aspect-auto overflow-hidden bg-[#16223A]">
              <ResponsiveImage
                id={primaryHeroArticle.featuredImage || "/hull-marina-hero.jpg"}
                alt={decodeHtml(primaryHeroArticle.title)}
                width={1400}
                height={1100}
                className="absolute inset-0 h-full w-full object-cover group-hover:scale-[1.02] transition-transform duration-1000"
                fetchPriority="high"
                loading="eager"
                sizes="(max-width: 1024px) 100vw, 58vw"
              />
            </div>
          </a>
        </section>
      )}

      {/* ── MORE STORIES STRIP ─────────────────────────────────────────────── */}
      <section className="border-b border-border">
        <h1 className="sr-only">
          HU NOW: Hull&apos;s independent guide to events, food and culture
        </h1>
        <div className="max-w-7xl mx-auto px-4 grid md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-border">
          {sideArticles.map((a) => (
            <a
              key={a.id}
              href={articlePath(a)}
              className="group flex items-start gap-5 py-6 md:py-8 md:px-7 md:first:pl-0 md:last:pr-0"
            >
              <div className="min-w-0 flex-1">
                <div className="kicker mb-2">{a.category}</div>
                <h3 className="text-lg lg:text-xl font-bold leading-[1.2]">
                  <span className="hl">{decodeHtml(a.title)}</span>
                </h3>
              </div>
              <div className="size-24 shrink-0 overflow-hidden bg-muted">
                <img
                  src={img(a.featuredImage, 240, 240)}
                  alt=""
                  width={240}
                  height={240}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                  onError={(e) => {
                    e.currentTarget.style.visibility = "hidden";
                  }}
                />
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* ── WHAT'S ON ──────────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 py-16 md:py-24 grid lg:grid-cols-12 gap-x-12 gap-y-10">
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-32">
            <h2 className="text-4xl md:text-6xl font-display">Coming up in Hull</h2>
            <div className="mt-7 flex flex-wrap gap-2 max-w-sm">
              {(
                [
                  { label: "Today", search: { when: "today" as const } },
                  { label: "This weekend", search: { when: "weekend" as const } },
                  { label: "Free", search: { free: true } },
                  { label: "Music", search: { category: "Music" } },
                  { label: "Food & drink", search: { category: "Food & Drink" } },
                  { label: "Arts", search: { category: "Arts" } },
                ] as const
              ).map(({ label, search }) => (
                <Link
                  key={label}
                  to="/whats-on"
                  search={search}
                  className="inline-flex items-center h-11 px-4 text-[15px] font-medium border border-foreground/25 hover:border-accent hover:bg-accent transition-colors"
                >
                  {label}
                </Link>
              ))}
            </div>
            <Link to="/whats-on" className="link-arrow mt-6">
              Full calendar <ArrowRight />
            </Link>
          </div>
        </div>
        <ul className="lg:col-span-8 border-t border-foreground">
          {events.length === 0 && (
            <li className="py-8 text-muted-foreground">
              Nothing listed yet. Check the full calendar.
            </li>
          )}
          {events.map((e) => (
            <li key={e.id} className="border-b border-border">
              <Link
                to="/events/$slug"
                params={{ slug: e.slug }}
                className="group grid grid-cols-[4.5rem_1fr] sm:grid-cols-[6.5rem_1fr_9rem] gap-4 sm:gap-7 items-center py-5"
              >
                <div suppressHydrationWarning>
                  <div className="font-display text-6xl sm:text-7xl leading-[0.85]">
                    {Number(e.startDate.slice(8, 10))}
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-muted-foreground capitalize">
                    {formatWeekday(e.startDate).toLowerCase()},{" "}
                    {new Date(`${e.startDate}T12:00:00Z`).toLocaleDateString("en-GB", {
                      month: "short",
                      timeZone: "UTC",
                    })}
                  </div>
                </div>
                <div className="min-w-0">
                  <h3 className="text-xl sm:text-2xl font-bold leading-[1.15]">
                    <span className="hl">{decodeHtml(e.title)}</span>
                  </h3>
                  <p className="mt-2 text-[15px] text-muted-foreground">
                    {cleanLocation(e.locationName)}
                    {e.startTime ? `, ${e.startTime}` : ""}
                  </p>
                </div>
                <div className="hidden sm:block aspect-[4/3] overflow-hidden bg-muted">
                  <img
                    src={img(e.featuredImage, 360, 270)}
                    alt=""
                    width={360}
                    height={270}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                    onError={(ev) => {
                      ev.currentTarget.style.visibility = "hidden";
                    }}
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ── LATEST STORIES ─────────────────────────────────────────────────── */}
      <section className="bg-muted">
        <div className="max-w-7xl mx-auto px-4 py-16 md:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <h2 className="text-4xl md:text-6xl font-display">Latest stories</h2>
            <Link to="/stories" className="link-arrow">
              All stories <ArrowRight />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-14">
            {latestArticles.slice(0, 6).map((a, i) => (
              <div key={a.id} className={i > 3 ? "hidden lg:block" : ""}>
                <ArticleCard article={a} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── INDEPENDENT HULL ───────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 py-16 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <h2 className="text-4xl md:text-6xl font-display">Independent Hull</h2>
          <Link to="/places" className="link-arrow">
            All places <ArrowRight />
          </Link>
        </div>
        {listings.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-12">
            {listings.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        )}
      </section>

      {/* ── NEWSLETTER ─────────────────────────────────────────────────────── */}
      <section className="bg-accent">
        <div className="max-w-7xl mx-auto px-4 py-16 md:py-24 grid lg:grid-cols-2 gap-10 lg:gap-20 items-end">
          <div>
            <h2 className="font-display-keep font-display uppercase text-[clamp(4rem,9vw,8.5rem)] leading-[0.86]">
              Hull in your inbox
            </h2>
            <p className="mt-6 text-lg md:text-xl leading-relaxed max-w-md">
              A free round-up every Thursday: what&apos;s on, what&apos;s opened and what&apos;s
              worth knowing in Hull this week.
            </p>
          </div>
          {nlDone ? (
            <p className="text-2xl font-bold" role="status">
              You&apos;re on the list. See you on Thursday.
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!nlEmail) return;
                try {
                  await subscribeNewsletter({
                    data: { email: nlEmail, segments: ["events", "offers"] },
                  });
                } catch {
                  // Keep the optimistic confirmation used by this lightweight signup form.
                }
                setNlDone(true);
              }}
            >
              <label htmlFor="home-newsletter" className="block text-[15px] font-semibold mb-2">
                Your email address
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="home-newsletter"
                  type="email"
                  required
                  value={nlEmail}
                  onChange={(e) => setNlEmail(e.target.value)}
                  className="sm:flex-1 min-w-0 shrink-0 h-14 bg-white px-5 text-base focus:outline-2 focus:outline-[#0B1424]"
                />
                <button type="submit" className="btn-ink h-14">
                  Subscribe
                </button>
              </div>
              <p className="mt-3 text-sm">Unsubscribe any time.</p>
            </form>
          )}
        </div>
      </section>

      {/* ── NEIGHBOURHOODS ─────────────────────────────────────────────────── */}
      <section className="max-w-7xl mx-auto px-4 py-16 md:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <h2 className="text-4xl md:text-6xl font-display">Hull neighbourhoods</h2>
          <Link to="/areas" className="link-arrow">
            All areas <ArrowRight />
          </Link>
        </div>
        <div className="flex gap-4 overflow-x-auto -mx-4 px-4 pb-2 scroll-pl-4 md:mx-0 md:px-0 md:grid md:grid-cols-5 snap-x">
          {HULL_AREAS.map(({ label, slug, desc }) => (
            <Link
              key={slug}
              to="/areas/$area"
              params={{ area: slug }}
              className="group shrink-0 w-56 md:w-auto snap-start"
            >
              <div className="aspect-[3/4] overflow-hidden bg-muted mb-4">
                <img
                  src={AREA_IMAGES[slug]?.src}
                  alt={AREA_IMAGES[slug]?.alt ?? `${label}, Hull`}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
                />
              </div>
              <h3 className="text-xl font-bold">
                <span className="hl">{label}</span>
              </h3>
              <p className="mt-1 text-[15px] text-muted-foreground leading-snug">{desc}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 pb-16 grid grid-cols-1 lg:grid-cols-2 gap-10 empty:hidden">
        <PollWidget />
        <AdSlot placement="Sidebar Ad" />
      </section>

      {/* ── TIPS ───────────────────────────────────────────────────────────── */}
      <section className="border-t border-border">
        <div className="max-w-7xl mx-auto px-4 py-10 md:py-14 flex flex-wrap items-center justify-between gap-6">
          <p className="text-xl md:text-2xl font-bold tracking-tight max-w-2xl">
            Seen something we should cover? Openings, events and news from across Hull.
          </p>
          <Link to="/contact" className="btn-accent">
            Send us a tip <ArrowRight className="size-4" />
          </Link>
        </div>
      </section>
    </PublicLayout>
  );
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
