import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import type { Article } from "@/types";
import { PollWidget } from "@/components/PollWidget";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import { useStore } from "@/lib/store";
import { articlePath } from "@/lib/taxonomy";
import { formatFullDate, formatWeekday } from "@/lib/dates";
import { subscribeNewsletter } from "@/lib/public.functions";
import { buildSeoMeta } from "@/lib/seo-meta";
import { isInSeason, seasonOf } from "@/lib/seasons";
import { AREA_IMAGES } from "@/lib/area-images";

export const Route = createFileRoute("/")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const { getSettings } = await import("@/lib/settings.functions");
    const { getMostReadArticles } = await import("@/lib/analytics.functions");
    const [store, mostRead, settings] = await Promise.all([
      getStoreFromDatabase(),
      getMostReadArticles().catch(() => [] as string[]),
      getSettings().catch(() => ({}) as Record<string, string>),
    ]);
    return {
      articles: store.articles,
      events: store.events,
      listings: store.listings,
      settings,
      mostRead,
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
    mostRead,
  } = Route.useLoaderData();
  const [nlEmail, setNlEmail] = useState("");
  const [nlDone, setNlDone] = useState(false);
  const [nlPending, setNlPending] = useState(false);
  const [nlError, setNlError] = useState("");
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pageRef.current || !("IntersectionObserver" in window)) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          if (!motion.matches) entry.target.classList.add("home-revealed");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12 },
    );
    pageRef.current.querySelectorAll("[data-home-reveal]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);
  const storeEvents = useStore((s) => s.events);
  const storeArticles = useStore((s) => s.articles);
  const storeListings = useStore((s) => s.listings);

  // Prioritize canonical server loader data for SSR and client hydration
  const allEvents = loaderEvents?.length ? loaderEvents : storeEvents;
  const allArticles = loaderArticles?.length ? loaderArticles : storeArticles;
  const allListingsData = loaderListings?.length ? loaderListings : storeListings;

  const today = todayIso();
  const publishedEvents = allEvents
    .filter(
      (e) =>
        e.status === "published" &&
        !e.isAway &&
        (e.endDate || e.startDate) >= today &&
        (seasonOf(e.slug) !== "fair" || isInSeason(e.slug, today)),
    )
    .sort((a, b) => {
      const at = a.startDate < today ? today : a.startDate;
      const bt = b.startDate < today ? today : b.startDate;
      return at.localeCompare(bt) || (a.startTime || "").localeCompare(b.startTime || "");
    });
  const events = curateHomepageEvents(publishedEvents, 6);
  const articles = allArticles
    .filter((a) => a.status === "published")
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const listings = allListingsData.filter((l) => l.isFeatured).slice(0, 4);

  const {
    primaryHeroArticle,
    sideArticles,
    latestArticles,
    mostReadArticles,
  } = curateHomepageArticles(articles, settings?.home_lead_article_id, mostRead);

  // [3] Live date string for the hero masthead
  const liveDate = formatFullDate();

  return (
    <PublicLayout>
      <div className="home-editorial" ref={pageRef}>
        <div className="home-edition-bar">
          <div className="home-container home-edition">
            <span>Hull &amp; East Yorkshire · Independent City Magazine</span>
            <span className="home-edition-meta">
              <time suppressHydrationWarning>{liveDate}</time>
            </span>
          </div>
        </div>
        <h1 className="sr-only">HU NOW: Hull's independent guide to events, food and culture</h1>

        {primaryHeroArticle && (
          <section className="home-front-full">
            <a href={articlePath(primaryHeroArticle)} className="home-cover">
              <div className="home-cover-photo">
                <ResponsiveImage
                  id={homeStoryImage(primaryHeroArticle)}
                  alt={decodeHtml(primaryHeroArticle.title)}
                  width={1600}
                  height={1060}
                  loading="eager"
                  fetchPriority="high"
                  sizes="(max-width: 767px) 100vw, 58vw"
                  className="home-photo"
                />
              </div>
              <div className="home-cover-copy">
                <span className="home-category">{primaryHeroArticle.category}</span>
                <h2>{decodeHtml(primaryHeroArticle.title)}</h2>
                <p>{decodeHtml(primaryHeroArticle.excerpt)}</p>
                <div className="home-cover-bottom">
                  <span className="home-read">
                    Read the story <ArrowRight size={17} />
                  </span>
                  <span className="home-meta">
                    {primaryHeroArticle.author || "HU NOW"} · {primaryHeroArticle.readingMinutes || 5} min read
                  </span>
                </div>
              </div>
            </a>
            {sideArticles.length > 0 && (
              <div className="home-front-stories-wrap">
                <div className="home-container home-front-stories">
                  {sideArticles.map((article) => (
                    <a href={articlePath(article)} key={article.id} className="home-small-story">
                      <div className="home-small-image">
                        <ResponsiveImage
                          id={homeStoryImage(article)}
                          alt={decodeHtml(article.title)}
                          width={240}
                          height={180}
                          className="home-photo"
                          sizes="(max-width: 767px) 88px, 112px"
                        />
                      </div>
                      <div>
                        <span className="home-category">{article.category}</span>
                        <h3>{decodeHtml(article.title)}</h3>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        <section className="home-container home-section" aria-labelledby="home-events">
          <div className="home-section-head">
            <div>
              <h2 id="home-events">Coming up in Hull</h2>
              <p>Good nights out. Great days in the city.</p>
            </div>
            <Link to="/whats-on" className="home-text-link">
              Full calendar <ArrowRight size={18} />
            </Link>
          </div>
          <nav aria-label="Find events" className="home-filters">
            {(
              [
                { label: "Today", search: { when: "today" as const } },
                { label: "This weekend", search: { when: "weekend" as const } },
                { label: "Free", search: { free: true } },
                { label: "Music", search: { category: "Music" } },
                { label: "Comedy", search: { category: "Comedy" } },
                { label: "Food & drink", search: { category: "Food & Drink" } },
                { label: "Arts", search: { category: "Arts" } },
              ] as const
            ).map(({ label, search }) => (
              <Link key={label} to="/whats-on" search={search}>
                {label}
              </Link>
            ))}
          </nav>
          <div className="home-events-grid" data-home-reveal>
            {events.map((event, index) => (
              <Link
                key={event.id}
                to="/events/$slug"
                params={{ slug: event.slug }}
                className="home-event"
              >
                <div className="home-event-image">
                  <ResponsiveImage
                    id={event.featuredImage}
                    alt={`${decodeHtml(event.title)} at ${cleanLocation(event.locationName)}`}
                    width={600}
                    height={450}
                    className="home-photo"
                    sizes={index < 3 ? "(max-width: 767px) 100vw, 30vw" : "(max-width: 767px) 96px, 108px"}
                  />
                  <time
                    className="home-event-date"
                    dateTime={event.startDate}
                    suppressHydrationWarning
                  >
                    <strong>{Number(event.startDate.slice(8, 10))}</strong>
                    <span>
                      {new Date(event.startDate + "T12:00:00Z").toLocaleDateString("en-GB", {
                        month: "short",
                        timeZone: "UTC",
                      })}
                    </span>
                  </time>
                </div>
                <div className="home-event-copy">
                  <span className="home-category">{event.category}</span>
                  <h3>{decodeHtml(event.title)}</h3>
                  <p>{cleanLocation(event.locationName)}</p>
                  <span className="home-meta" suppressHydrationWarning>
                    {formatWeekday(event.startDate)}
                    {event.startTime ? " · " + event.startTime : ""}
                  </span>
                </div>
              </Link>
            ))}
          </div>
          {events.length === 0 && (
            <p className="home-empty">
              New events are on their way. Explore the full calendar for more.
            </p>
          )}
        </section>

        {latestArticles.length > 0 && (
          <section className="home-stories-band">
            <div className="home-container home-section">
              <div className="home-section-head">
                <div>
                  <h2>The latest read</h2>
                  <p>Stories, local knowledge and places worth knowing.</p>
                </div>
                <Link to="/stories" className="home-text-link">
                  All stories <ArrowRight size={18} />
                </Link>
              </div>
              <div className="home-stories-grid" data-home-reveal>
                {latestArticles.slice(0, 4).map((article, i) => (
                  <HomeStory key={article.id} article={article} lead={i === 0} />
                ))}
              </div>
              {mostReadArticles.length > 0 && (
                <div className="home-most-read">
                  <div className="home-most-read-label">Most read on HU NOW this month</div>
                  <div className="home-most-read-grid">
                    {mostReadArticles.map((article, idx) => (
                      <a
                        key={article.id}
                        href={articlePath(article)}
                        className="home-most-read-item"
                      >
                        <span className="home-most-read-num">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <div>
                          <span className="home-category">{article.category}</span>
                          <h3>{decodeHtml(article.title)}</h3>
                        </div>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {listings.length > 0 && (
          <section className="home-container home-section">
            <div className="home-section-head">
              <div>
                <h2>Discover Hull</h2>
                <p>From familiar favourites to your next new find.</p>
              </div>
              <Link to="/places" className="home-text-link">
                All places <ArrowRight size={18} />
              </Link>
            </div>
            <div className="home-places-grid" data-home-reveal>
              {listings.map((place) => (
                <Link
                  key={place.id}
                  to="/places/$slug"
                  params={{ slug: place.slug }}
                  className="home-place"
                >
                  <div className="home-place-image">
                    <ResponsiveImage
                      id={place.featuredImage}
                      alt={place.name}
                      width={640}
                      height={480}
                      sizes="(max-width: 767px) 50vw, 25vw"
                      className="home-photo"
                    />
                  </div>
                  <span className="home-category">
                    {place.category} · {place.area}
                  </span>
                  <h3>{place.name}</h3>
                  <p>{decodeHtml(place.description)}</p>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="home-container home-newsletter-wrap">
          <div className="home-newsletter" data-home-reveal>
            <div>
              <span className="home-category">The weekly edition</span>
              <h2>
                A little more Hull.
                <br />
                In your inbox.
              </h2>
              <p>Events, food guides and local finds. A free round-up every Thursday.</p>
            </div>
            {nlDone ? (
              <p role="status" className="home-signup-success">
                You're on the list. See you on Thursday.
              </p>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!nlEmail || nlPending) return;
                  setNlPending(true);
                  setNlError("");
                  try {
                    await subscribeNewsletter({
                      data: { email: nlEmail, segments: ["events", "offers"] },
                    });
                    setNlDone(true);
                  } catch {
                    setNlError("We couldn't subscribe you. Please try again.");
                  } finally {
                    setNlPending(false);
                  }
                }}
              >
                <label htmlFor="home-newsletter">Your email address</label>
                <div className="home-signup-fields">
                  <input
                    id="home-newsletter"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={nlEmail}
                    onChange={(e) => setNlEmail(e.target.value)}
                    placeholder="you@example.com"
                    aria-describedby={nlError ? "home-signup-error" : undefined}
                  />
                  <button type="submit" disabled={nlPending}>
                    {nlPending ? "Subscribing…" : "Sign me up"} <ArrowRight size={18} />
                  </button>
                </div>
                {nlError && (
                  <p id="home-signup-error" role="alert">
                    {nlError}
                  </p>
                )}
                <p className="home-meta">
                  Unsubscribe any time. <Link to="/privacy">Privacy policy</Link>
                </p>
              </form>
            )}
          </div>
        </section>

        <section className="home-container home-section">
          <div className="home-section-head">
            <div>
              <h2>A city of neighbourhoods</h2>
              <p>Find your corner of Hull.</p>
            </div>
            <Link to="/areas" className="home-text-link">
              All areas <ArrowRight size={18} />
            </Link>
          </div>
          <div className="home-areas-grid" data-home-reveal>
            {HULL_AREAS.map(({ label, slug, desc }) => (
              <div key={slug} className="home-area">
                <div className="home-area-image">
                  <Link to="/areas/$area" params={{ area: slug }} className="block w-full h-full">
                    <ResponsiveImage
                      id={AREA_IMAGES[slug]?.src ?? "/hull-marina-hero.jpg"}
                      alt={AREA_IMAGES[slug]?.alt ?? label + ", Hull"}
                      width={480}
                      height={360}
                      sizes="(max-width: 767px) 50vw, 20vw"
                      className="home-photo"
                    />
                    <span className="home-area-arrow" aria-hidden="true">
                      <ArrowRight size={18} />
                    </span>
                  </Link>
                  {AREA_IMAGES[slug]?.credit && (
                    <a
                      className="home-area-credit-badge"
                      href={AREA_IMAGES[slug].source}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Photo: ${AREA_IMAGES[slug].credit}`}
                    >
                      © Photo
                    </a>
                  )}
                </div>
                <Link to="/areas/$area" params={{ area: slug }}>
                  <h3>{label}</h3>
                  <p>{desc}</p>
                </Link>
              </div>
            ))}
          </div>
        </section>

        <div className="home-container home-extras">
          <PollWidget />
          <AdSlot placement="Sidebar Ad" />
        </div>
        <section className="home-container home-tip">
          <div>
            <h2>Got a Hull story?</h2>
            <p>A new opening, a local event or something we should know.</p>
          </div>
          <Link to="/contact" className="home-text-link">
            Tell us about it <ArrowRight size={18} />
          </Link>
        </section>
      </div>
    </PublicLayout>
  );
}

function homeStoryImage(article: Article) {
  return article.featuredImage || "/hull-marina-hero.jpg";
}

function curateHomepageEvents<
  T extends { id: string; title: string; locationName: string; startDate: string },
>(events: T[], limit: number): T[] {
  // 1. Deduplicate identical event titles (e.g. multi-night runs of the same show)
  const seenTitles = new Set<string>();
  const uniqueTitleEvents: T[] = [];
  for (const e of events) {
    const key = decodeHtml(e.title).toLowerCase().trim();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    uniqueTitleEvents.push(e);
  }

  // 2. The soonest events, with no venue taking more than half the slots until others run out
  const perVenue = Math.ceil(limit / 2);
  const venueCounts = new Map<string, number>();
  const picked: T[] = [];
  const overflow: T[] = [];
  for (const e of uniqueTitleEvents.slice(0, limit * 3)) {
    const venueKey = cleanLocation(e.locationName).toLowerCase();
    const count = venueCounts.get(venueKey) ?? 0;
    if (count < perVenue && picked.length < limit) {
      venueCounts.set(venueKey, count + 1);
      picked.push(e);
    } else {
      overflow.push(e);
    }
  }
  picked.push(...overflow.slice(0, limit - picked.length));
  return picked.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

function curateHomepageArticles(articles: Article[], leadId?: string, mostReadIds: string[] = []) {
  const now = todayIso();
  // Seasonal guides leave the front page when their season ends
  const current = articles.filter((a) => !a.hideFromHome && isInSeason(a.slug, now));
  const newestFirst = [...current].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt),
  );
  // What is about to happen leads: Christmas guides in December, fair guides in October
  const timely = newestFirst.filter((a) => seasonOf(a.slug));
  const ranked = [...timely, ...newestFirst.filter((a) => !seasonOf(a.slug))];

  const primaryHeroArticle =
    articles.find((a) => a.id === leadId) ?? ranked.find((a) => a.isFeatured) ?? ranked[0];
  const remaining = ranked.filter((a) => a.id !== primaryHeroArticle?.id);

  const usedImages = new Set<string>();
  if (primaryHeroArticle) usedImages.add(homeStoryImage(primaryHeroArticle));

  const pickDistinct = (pool: Article[], count: number): Article[] => {
    const picked: Article[] = [];
    const spare: Article[] = [];
    for (const a of pool) {
      if (picked.length >= count) break;
      const key = homeStoryImage(a);
      if (usedImages.has(key)) spare.push(a);
      else {
        usedImages.add(key);
        picked.push(a);
      }
    }
    return [...picked, ...spare.slice(0, count - picked.length)];
  };

  const sideArticles = pickDistinct(remaining, 3);
  const sideIds = new Set(sideArticles.map((a) => a.id));
  const latestArticles = pickDistinct(
    remaining.filter((a) => !sideIds.has(a.id)),
    4,
  );
  // Real page views from the last 30 days, in order
  const mostReadArticles = mostReadIds
    .map((id) => current.find((a) => a.id === id))
    .filter((a): a is Article => Boolean(a))
    .slice(0, 4);

  return { primaryHeroArticle, sideArticles, latestArticles, mostReadArticles };
}

function HomeStory({ article, lead = false }: { article: Article; lead?: boolean }) {
  const cleanTitle = decodeHtml(article.title);
  return (
    <a href={articlePath(article)} className={lead ? "home-story home-story-lead" : "home-story"}>
      <div className="home-story-image">
        <ResponsiveImage
          id={homeStoryImage(article)}
          alt={cleanTitle}
          width={900}
          height={600}
          sizes={lead ? "(max-width: 767px) 100vw, 50vw" : "(max-width: 767px) 96px, 160px"}
          className="home-photo"
        />
      </div>
      <div className="home-story-copy">
        <span className="home-category">{article.category}</span>
        <h3>{cleanTitle}</h3>
        {lead && <p>{decodeHtml(article.excerpt)}</p>}
        <span className="home-meta">
          {article.author || "HU NOW"} · {article.readingMinutes || 5} min read
        </span>
      </div>
    </a>
  );
}
function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
