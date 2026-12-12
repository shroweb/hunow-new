import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";

import { AdSlot } from "@/components/AdSlot";
import type { Article, Listing } from "@/types";
import { PollWidget } from "@/components/PollWidget";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import { HeroSlider } from "@/components/HeroSlider";
import { useStore } from "@/lib/store";
import { articlePath } from "@/lib/taxonomy";
import { eventCardDate, formatEventDate, formatFullDate, formatShortMonth } from "@/lib/dates";
import { subscribeNewsletter } from "@/lib/public.functions";
import { buildSeoMeta } from "@/lib/seo-meta";
import { img, imgSrcSet } from "@/data/seed";
import { curateHomeEvents, curateHomeStories, storyImage } from "@/lib/home-curation";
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
    const { curateHomeEvents } = await import("@/lib/home-curation");
    const today = new Date().toISOString().slice(0, 10); // same day as the page uses
    // Send phones only what the homepage shows, not every event and draft
    return {
      articles: store.articles.filter((a) => a.status === "published"),
      events: curateHomeEvents(store.events, settings ?? {}, today, 6),
      listings: store.listings,
      settings,
      mostRead,
    };
  },
  head: ({ loaderData }) => {
    const seo = buildSeoMeta({
      title: "HU NOW — Hull's Independent Guide to Events, Food & Culture",
      description:
        "The independent guide to Kingston upon Hull and East Yorkshire. Live music, food and drink, cultural events, hidden gems, and local directories.",
      path: "/",
    });
    // Start the top story's photo straight away (it is the biggest thing on a phone screen)
    const lead = loaderData
      ? curateHomeStories(loaderData.articles, loaderData.settings ?? {}, todayIso(), loaderData.mostRead).lead
      : undefined;
    const id = lead ? storyImage(lead) : "";
    const srcSet = id ? imgSrcSet(id, [400, 600, 800, 1200, 1600], 1060) : undefined;
    return id
      ? {
          ...seo,
          links: [
            ...((seo as { links?: object[] }).links ?? []),
            { rel: "preload", as: "image", href: img(id, 1600, 1060), imageSrcSet: srcSet, imageSizes: "(max-width: 767px) 100vw, 58vw", fetchPriority: "high" as const },
          ],
        }
      : seo;
  },
  component: Index,
});

// [1] Hull neighbourhood data for the areas strip
const HULL_AREAS = [
  { label: "Old Town", slug: "old-town", area: "Old Town", desc: "Medieval streets, museums, historic pubs" },
  { label: "Marina", slug: "marina", area: "Marina", desc: "Waterfront dining, nightlife, live music" },
  { label: "Hessle Road", slug: "hessle-road", area: "Hessle Road", desc: "Authentic Hull, fish heritage, pubs" },
  { label: "The Avenues", slug: "avenues", area: "Avenues", desc: "Cafés, independent shops, parks" },
  { label: "City Centre", slug: "city-centre", area: "City Centre", desc: "Shopping, bars, theatres, galleries" },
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
  const events = curateHomeEvents(allEvents, settings ?? {}, today, 6);
  const {
    lead: primaryHeroArticle,
    leads: heroArticles,
    side: sideArticles,
    latest: latestArticles,
    mostRead: mostReadArticles,
  } = curateHomeStories(allArticles, settings ?? {}, today, mostRead);
  // Server render uses today's mix; the browser then reshuffles so each visit differs
  const [discoverSeed, setDiscoverSeed] = useState<number | null>(null);
  useEffect(() => setDiscoverSeed(Math.floor(Math.random() * 2 ** 31)), []);
  const listings = pickDiscoverPlaces(allListingsData, today, discoverSeed);
  const placesByArea = new Map<string, number>();
  for (const l of allListingsData) placesByArea.set(l.area, (placesByArea.get(l.area) ?? 0) + 1);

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
            {heroArticles.length > 1 ? (
              <HeroSlider
                items={heroArticles}
                labels={heroArticles.map((a) => decodeHtml(a.title))}
                renderSlide={(article, i) => <HomeCover article={article} first={i === 0} />}
              />
            ) : (
              <HomeCover article={primaryHeroArticle} first />
            )}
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
            {events.map((event, index) => {
              const shown = eventCardDate(event);
              return (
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
                    className={shown.onNow ? "home-event-date home-event-date-run" : "home-event-date"}
                    dateTime={shown.date}
                    suppressHydrationWarning
                  >
                    {shown.onNow && <em>Until</em>}
                    <strong>{Number(shown.date.slice(8, 10))}</strong>
                    <span>{formatShortMonth(shown.date)}</span>
                  </time>
                </div>
                <div className="home-event-copy">
                  <span className="home-category">{event.category}</span>
                  <h3>{decodeHtml(event.title)}</h3>
                  <p>{cleanLocation(event.locationName)}</p>
                  <span className="home-meta" suppressHydrationWarning>
                    {shown.onNow ? `On now · until ${formatEventDate(shown.date)}` : formatEventDate(event.startDate)}
                    {!shown.onNow && event.startTime ? " · " + event.startTime : ""}
                  </span>
                </div>
              </Link>
              );
            })}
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
            {HULL_AREAS.map(({ label, slug, area, desc }) => (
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
                  {(placesByArea.get(area) ?? 0) > 0 && (
                    <span className="home-area-count">
                      {placesByArea.get(area)} {placesByArea.get(area) === 1 ? "place" : "places"}
                    </span>
                  )}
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

const homeStoryImage = storyImage;

function HomeCover({ article, first }: { article: Article; first: boolean }) {
  return (
    <a href={articlePath(article)} className="home-cover">
      <div className="home-cover-photo">
        <ResponsiveImage
          id={homeStoryImage(article)}
          alt={decodeHtml(article.title)}
          width={1600}
          height={1060}
          loading={first ? "eager" : "lazy"}
          fetchPriority={first ? "high" : undefined}
          sizes="(max-width: 767px) 100vw, 58vw"
          className="home-photo"
        />
      </div>
      <div className="home-cover-copy">
        <span className="home-category">{article.category}</span>
        <h2>{decodeHtml(article.title)}</h2>
        <p>{decodeHtml(article.excerpt)}</p>
        <div className="home-cover-bottom">
          <span className="home-read">
            Read the story <ArrowRight size={17} />
          </span>
          <span className="home-meta">
            {article.author || "HU NOW"} · {article.readingMinutes || 5} min read
          </span>
        </div>
      </div>
    </a>
  );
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
/**
 * Eight random places for "Discover Hull", spread across categories so the
 * grid never fills up with one type. With no seed (server render) the mix
 * is fixed for the day, so the first paint matches what the browser renders.
 */
function pickDiscoverPlaces(all: Listing[], today: string, seed: number | null = null): Listing[] {
  const usable = all.filter((l) => l.featuredImage && l.status !== "draft");
  let state = (seed ?? Math.floor(Date.parse(today) / 86_400_000)) >>> 0 || 1;
  const random = () => {
    // mulberry32: small, fast, repeatable for a given seed
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffled = [...usable].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // Round-robin over categories in shuffled order for variety
  const byCategory = new Map<string, Listing[]>();
  for (const l of shuffled) byCategory.set(l.category, [...(byCategory.get(l.category) ?? []), l]);
  const groups = [...byCategory.values()];
  const picks: Listing[] = [];
  for (let round = 0; picks.length < 8 && groups.some((g) => g.length > round); round++) {
    for (const g of groups) if (g[round] && picks.length < 8) picks.push(g[round]);
  }
  return picks;
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}
