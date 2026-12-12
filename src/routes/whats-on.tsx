import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState, useEffect, useRef } from "react";
import { oneOf, optional, str } from "@/lib/search-params";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { EventCard } from "@/components/cards";
import { PaginationControls } from "@/components/PaginationControls";
import { CardGridSkeleton } from "@/components/CardSkeleton";
import { fetchPagedEvents } from "@/lib/content-read.functions";
import { SortSelect } from "@/components/SortSelect";

const EVENT_SORTS = [
  { value: "soonest", label: "Soonest" },
  { value: "latest", label: "Furthest ahead" },
  { value: "az", label: "Name A–Z" },
] as const;
type EventSort = (typeof EVENT_SORTS)[number]["value"];
import type { EventItem } from "@/types";
import { VENUES } from "@/lib/venues";
import { seasonalPagesInSeason } from "@/lib/seasonal-pages";

const PER_PAGE = 12;

const searchSchema = (s: Record<string, unknown>) =>
    optional({
  category: str(s.category),
  free: s.free === true || s.free === "true" ? true : s.free === false || s.free === "false" ? false : undefined,
  when: oneOf(s.when, ["today", "weekend"] as const),
});

import { buildSeoMeta } from "@/lib/seo-meta";

export const Route = createFileRoute("/whats-on")({
  validateSearch: searchSchema,
  // First page of events is rendered on the server, so visitors and search engines see it immediately
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    try {
      const res = await fetchPagedEvents({
        data: {
          category: deps.category,
          freeOnly: deps.free || undefined,
          when: deps.when,
          page: 1,
          limit: PER_PAGE,
          status: "published",
        },
      });
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
      return {
        initial: { items: res.items as EventItem[], totalCount: res.totalCount },
        seasonal: seasonalPagesInSeason(today).map((p) => ({ slug: p.slug, name: p.name })),
      };
    } catch {
      return { initial: null, seasonal: [] as { slug: string; name: string }[] };
    }
  },
  head: ({ match }) => {
    const { category, free, when } = match.search;
    const label = when === "today" ? "today" : when === "weekend" ? "this weekend" : "";
    const kind = category ? `${category} events` : free ? "Free events" : "What's on";
    const filtered = category || free || when;
    const seo = buildSeoMeta({
      title: filtered ? `${kind} in Hull${label ? ` ${label}` : ""}` : "What's On in Hull — Gigs, Shows & Events Guide",
      description:
        "Events coming up in Hull and East Yorkshire: gigs, theatre, comedy, sport, family days out and markets, with dates from the venues.",
      path: "/whats-on",
    });
    return {
      ...seo,
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "Where are the best live music and entertainment venues in Hull?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Major touring acts and arena shows head to Connexin Live (Hull Arena) near the marina. For independent, grassroots, and alternative music, The New Adelphi Club on De Grey Street, The Polar Bear on Spring Bank, and Social on Humber Street are legendary local hubs.",
                },
              },
              {
                "@type": "Question",
                name: "What theatres operate in Hull for touring plays and comedy?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Hull New Theatre in Kingston Square hosts major West End touring productions, ballet, and opera. Hull Truck Theatre on Ferensway is renowned for producing groundbreaking homegrown drama, independent productions, and stand-up comedy.",
                },
              },
              {
                "@type": "Question",
                name: "What are the biggest annual festivals in Hull?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Hull hosts several major festivals throughout the year: Hull Fair in October (Europe's largest travelling fair), Humber Street Sesh in August (celebrating hundreds of regional musicians), Freedom Festival in late summer (international arts and street theatre), and Pride in Hull.",
                },
              },
              {
                "@type": "Question",
                name: "How can event organizers list an upcoming event on HU NOW?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Organisers, venues, and promoters can submit events directly through HU NOW's submission portal at hunow.co.uk/submit for review and inclusion in our city calendar.",
                },
              },
            ],
          }),
        },
      ],
    };
  },
  component: WhatsOn,
});

const CATEGORIES = [
  "All",
  "Sport",
  "Music",
  "Food & Drink",
  "Arts",
  "Comedy",
  "Family",
  "Theatre",
  "Community",
  "Nightlife",
];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function weekendRange(): [string, string] {
  const now = new Date();
  const day = now.getDay(); // 0=Sun,6=Sat
  const daysToSat = day === 6 ? 0 : 6 - day;
  const sat = new Date(now);
  sat.setDate(now.getDate() + daysToSat);
  const sun = new Date(sat);
  sun.setDate(sat.getDate() + 1);
  return [sat.toISOString().slice(0, 10), sun.toISOString().slice(0, 10)];
}

function WhatsOn() {
  const search = Route.useSearch();
  const { initial, seasonal } = Route.useLoaderData();
  // The server has already applied the filters in the address
  const useInitial = !!initial;
  const skipFirstFetch = useRef(useInitial);
  const [events, setEvents] = useState<EventItem[]>(useInitial ? initial.items : []);
  const [totalCount, setTotalCount] = useState(useInitial ? initial.totalCount : 0);
  const [loading, setLoading] = useState(!useInitial);
  const [loadFailed, setLoadFailed] = useState(false);

  const [category, setCategory] = useState(search.category ?? "All");
  const [freeOnly, setFreeOnly] = useState(search.free ?? false);
  const [when, setWhen] = useState<"today" | "weekend" | "all">(search.when ?? "all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [view, setView] = useState<"list" | "calendar">("list");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<EventSort>("soonest");

  // Debounce search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const requestIdRef = useRef(0);

  // Fetch events from server cleanly without race conditions
  useEffect(() => {
    if (skipFirstFetch.current) {
      skipFirstFetch.current = false;
      return;
    }
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setLoadFailed(false);
    fetchPagedEvents({
      data: {
        category: category === "All" ? undefined : category,
        freeOnly: freeOnly ? true : undefined,
        when: when === "all" ? undefined : when,
        q: debouncedQuery || undefined,
        page: view === "calendar" ? 1 : page,
        limit: view === "calendar" ? 200 : PER_PAGE,
        status: "published",
        sort: view === "calendar" ? undefined : sort,
      },
    })
      .then((res) => {
        if (requestIdRef.current !== reqId) return;
        setEvents(Array.isArray(res?.items) ? res.items : []);
        setTotalCount(typeof res?.totalCount === "number" ? res.totalCount : 0);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        if (requestIdRef.current === reqId) {
          setLoadFailed(true);
          setLoading(false);
        }
      });
  }, [category, freeOnly, when, debouncedQuery, page, view, sort]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [category, freeOnly, when, debouncedQuery, view, sort]);

  const totalPages = Math.ceil(totalCount / PER_PAGE);
  const paged = events;

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 py-12 md:py-16 border-b border-border">
        <div className="kicker mb-3">Live Calendar</div>
        <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-4">
          What's On in Hull
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mb-6">
          Gigs, theatre, comedy, sport and family days out across Hull, listed by date.{" "}
          <Link
            to="/submit"
            className="text-foreground font-medium underline decoration-accent decoration-2 underline-offset-4 hover:opacity-80"
          >
            Submit an event →
          </Link>
        </p>
        <div className="max-w-xl">
          <input
            type="search"
            aria-label="Search events, artists or venues"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search events, artists, or venues…"
            className="w-full bg-card border border-foreground/25 px-5 py-3.5 text-sm focus:border-foreground focus:outline-none"
          />
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
            <span className="text-muted-foreground">Quick picks:</span>
            <Link to="/whats-on-this-weekend" className="font-semibold underline decoration-accent decoration-2 underline-offset-4 hover:opacity-80">
              This weekend
            </Link>
            {seasonal.map((p) => (
              <a key={p.slug} href={`/${p.slug}`} className="font-semibold underline decoration-accent decoration-2 underline-offset-4 hover:opacity-80">
                {p.name}
              </a>
            ))}
            <a href="#venues" className="font-semibold underline decoration-accent decoration-2 underline-offset-4 hover:opacity-80">
              By venue
            </a>
          </p>
        </div>
      </section>

      <section className="border-b border-border bg-card/60">
        <div className="max-w-7xl mx-auto px-4 py-4 space-y-3">
          {/* Row 1: when, free, and how to view */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Date" className="inline-flex border border-foreground/20 bg-card">
                {([
                  ["all", "Any date"],
                  ["today", "Today"],
                  ["weekend", "This weekend"],
                ] as const).map(([v, label]) => (
                  <button
                    key={v}
                    aria-pressed={when === v}
                    onClick={() => setWhen(v)}
                    className={`px-3.5 py-2.5 sm:py-2 text-xs font-semibold whitespace-nowrap transition-colors ${when === v ? "bg-foreground text-background" : "hover:bg-foreground/5"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                aria-pressed={freeOnly}
                onClick={() => setFreeOnly((v) => !v)}
                className={`px-3.5 py-2.5 sm:py-2 text-xs font-semibold whitespace-nowrap border transition-colors ${freeOnly ? "bg-foreground text-background border-foreground" : "bg-card border-foreground/20 hover:bg-foreground/5"}`}
              >
                Free only
              </button>
              {(when !== "all" || category !== "All" || freeOnly) && (
                <button
                  onClick={() => {
                    setWhen("all");
                    setCategory("All");
                    setFreeOnly(false);
                  }}
                  className="px-2 py-2 text-xs font-semibold text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  Clear filters
                </button>
              )}
            </div>
            <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
              {view === "list" && <SortSelect value={sort} options={EVENT_SORTS} onChange={setSort} className="min-w-0 flex-1 sm:flex-none" />}
              <div role="group" aria-label="View" className="inline-flex border border-foreground/20 bg-card">
                {(["list", "calendar"] as const).map((v) => (
                  <button
                    key={v}
                    aria-pressed={view === v}
                    onClick={() => setView(v)}
                    className={`px-3.5 py-2.5 sm:py-2 text-xs font-semibold capitalize transition-colors ${view === v ? "bg-foreground text-background" : "hover:bg-foreground/5"}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {/* Row 2: type of event; scrolls sideways on phones, wraps on bigger screens */}
          <div className="flex gap-1.5 overflow-x-auto scrollbar-none sm:flex-wrap sm:overflow-visible -mx-4 px-4 sm:mx-0 sm:px-0">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
                className={`px-3 py-2 text-xs font-semibold whitespace-nowrap shrink-0 rounded-full transition-colors ${category === c ? "bg-accent text-foreground" : "text-foreground/75 hover:bg-foreground/5"}`}
              >
                {c === "All" ? "All types" : c}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-12">
        {loading && events.length === 0 ? (
          <CardGridSkeleton label="Loading events" />
        ) : loadFailed ? (
          <div className="py-32 text-center font-mono text-sm uppercase text-muted-foreground">
            Events could not be loaded. Please refresh and try again.
          </div>
        ) : events.length === 0 ? (
          <div className="py-24 text-center">
            <p className="font-editorial text-3xl md:text-4xl font-semibold mb-3">
              {when === "today"
                ? "No events listed for today"
                : "No events match your filters"}
            </p>
            <p className="text-muted-foreground mb-6">
              {when === "today"
                ? "Browse the full upcoming calendar to see what's on later this week."
                : "Try a different category, date, or search term."}
            </p>
            <button
              type="button"
              onClick={() => {
                setCategory("All");
                setFreeOnly(false);
                setWhen("all");
                setQuery("");
              }}
              className="btn-ink"
            >
              Show all upcoming events
            </button>
          </div>
        ) : view === "calendar" ? (
          <div className={loading ? "opacity-50 pointer-events-none transition-opacity" : ""}>
            <CalendarView events={events} />
          </div>
        ) : (
          <div className={loading ? "opacity-50 pointer-events-none transition-opacity" : ""}>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
              {paged.map((e) => (
                <EventCard key={e.id} event={e} />
              ))}
            </div>
            <PaginationControls
              page={page}
              totalPages={totalPages}
              total={totalCount}
              perPage={PER_PAGE}
              onPrev={() => setPage((p) => p - 1)}
              onNext={() => setPage((p) => p + 1)}
            />
          </div>
        )}
      </section>

      {/* Evergreen Editorial City Guide & FAQ Hub (Crawlable SEO Depth) */}
      <section id="venues" className="max-w-7xl mx-auto px-4 py-12 border-t border-border scroll-mt-24">
        <h2 className="text-3xl font-display uppercase mb-5">Browse by venue</h2>
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2">
          {VENUES.map((v) => (
            <li key={v.slug}>
              <Link
                to="/venues/$venue"
                params={{ venue: v.slug }}
                className="group flex items-center justify-between border-b border-foreground/10 py-3 font-semibold hover:text-accent-foreground"
              >
                {v.name}
                <span aria-hidden className="text-muted-foreground group-hover:translate-x-1 transition-transform">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="border-t border-border bg-secondary/40 py-10 px-4">
        <details className="max-w-4xl mx-auto group">
          <summary className="cursor-pointer list-none flex items-center justify-between gap-4 py-2">
            <div>
              <div className="kicker mb-1.5">City Event Guide</div>
              <h2 className="font-editorial text-2xl md:text-3xl font-semibold tracking-tight">
                Live Entertainment, Venues &amp; Festivals Across Hull
              </h2>
            </div>
            <span className="font-mono text-xs uppercase text-muted-foreground group-open:rotate-180 transition-transform">
              ▼
            </span>
          </summary>
          <div className="pt-8 space-y-12">
          <div>
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
              From packed arena tours on Myton Street to independent grassroots gigs in historic
              pubs, Kingston upon Hull is one of northern England's most vibrant, distinctive
              cultural centres. Whether you are planning a weekend visit, tracking upcoming comedy
              dates, or scouting free family activities during the school holidays, our
              weekly-updated listings cover every corner of the city.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 border-y border-border py-8">
            <div>
              <h3 className="text-xl font-bold uppercase mb-2">Major Arenas & Theatres</h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                <strong>Connexin Live Hull</strong> (the 3,500-capacity arena near Hull Marina)
                hosts global touring rock bands, stand-up comedians, and major sporting bouts. For
                theatre lovers, <strong>Hull New Theatre</strong> in Kingston Square welcomes
                national West End musicals, opera, and family pantomimes, while{" "}
                <strong>Hull Truck Theatre</strong> on Ferensway champions groundbreaking regional
                drama and intimate new writing.
              </p>
            </div>
            <div>
              <h3 className="text-xl font-bold uppercase mb-2">Grassroots Venues & Nightlife</h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                Hull's live music heritage runs deep. The legendary{" "}
                <strong>New Adelphi Club</strong> on De Grey Street has launched breakout bands for
                over four decades. Along Spring Bank, <strong>The Polar Bear Music Club</strong>{" "}
                offers late-night live sets and showcase nights, while the converted warehouses
                along <strong>Humber Street</strong> host acoustic sessions, DJ sets, and
                contemporary art exhibitions.
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-2xl md:text-3xl font-display uppercase mb-6">
              Major Annual Festivals & Celebrations
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Link
                to="/hull-fair"
                className="p-5 border border-border bg-background hover:border-accent transition-colors block group"
              >
                <div className="text-xs font-mono uppercase text-accent mb-1">
                  October Tradition
                </div>
                <div className="font-bold text-lg group-hover:text-accent transition-colors">
                  Hull Fair
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Europe’s largest travelling fair featuring over 250 spectacular rides and
                  attractions along Walton Street.
                </p>
              </Link>
              <Link
                to="/humber-street-sesh"
                className="p-5 border border-border bg-background hover:border-accent transition-colors block group"
              >
                <div className="text-xs font-mono uppercase text-accent mb-1">
                  August Music Festival
                </div>
                <div className="font-bold text-lg group-hover:text-accent transition-colors">
                  Humber Street Sesh
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  The UK’s premier grassroots festival showcasing over 200 homegrown artists across
                  Marina and Old Town stages.
                </p>
              </Link>
              <Link
                to="/freedom-festival"
                className="p-5 border border-border bg-background hover:border-accent transition-colors block group"
              >
                <div className="text-xs font-mono uppercase text-accent mb-1">
                  International Arts
                </div>
                <div className="font-bold text-lg group-hover:text-accent transition-colors">
                  Freedom Festival
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  World-class street theatre, acrobatic spectacles, outdoor dance, and community
                  exhibitions celebrating civil liberties.
                </p>
              </Link>
              <Link
                to="/christmas-lights-switch-on"
                className="p-5 border border-border bg-background hover:border-accent transition-colors block group"
              >
                <div className="text-xs font-mono uppercase text-accent mb-1">Winter Highlight</div>
                <div className="font-bold text-lg group-hover:text-accent transition-colors">
                  Christmas Lights Switch-On
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Queen Victoria Square illuminations, festive markets, and live stage entertainment
                  inaugurating the winter season.
                </p>
              </Link>
            </div>
          </div>

          <div className="pt-6">
            <h3 className="text-2xl md:text-3xl font-display uppercase mb-4">
              Frequently Asked Questions
            </h3>
            <div className="divide-y divide-border">
              <div className="py-4">
                <h4 className="font-bold text-base mb-1">
                  Where do the biggest touring bands play in Hull?
                </h4>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Connexin Live (Hull Arena) near the marina hosts major arena tours, rock bands,
                  and stadium comedy. For intimate touring acts, The New Adelphi Club, Polar Bear,
                  and Social on Humber Street are the go-to independent music rooms.
                </p>
              </div>
              <div className="py-4">
                <h4 className="font-bold text-base mb-1">
                  What theatres operate in Hull for touring plays and comedy?
                </h4>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Hull New Theatre in Kingston Square stages large West End touring musicals,
                  ballet, and opera. Hull Truck Theatre on Ferensway produces original regional
                  drama, award-winning plays, and regular comedy circuit nights.
                </p>
              </div>
              <div className="py-4">
                <h4 className="font-bold text-base mb-1">
                  Are there free events and community festivals in Hull?
                </h4>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Yes. Most outdoor programming during Freedom Festival, the Queen Victoria Square
                  Christmas Lights Switch-On, and Pride in Hull are free to attend. You can also
                  filter our calendar using the "Free" toggle above to discover no-cost community
                  activities.
                </p>
              </div>
              <div className="py-4">
                <h4 className="font-bold text-base mb-1">
                  How can event organisers list an event on HU NOW?
                </h4>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Organisers, promoters, and local venues can submit their event details via our
                  simple{" "}
                  <Link to="/submit" className="underline font-medium hover:text-accent">
                    event submission form
                  </Link>
                  . Submissions are reviewed by our editorial team and published to the live city
                  diary.
                </p>
              </div>
            </div>
          </div>
          </div>
        </details>
      </section>
    </PublicLayout>
  );
}

function CalendarView({ events }: { events: EventItem[] }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth()); // 0-indexed

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startPad = (firstDay.getDay() + 6) % 7; // Monday-first
  const totalCells = startPad + lastDay.getDate();
  const weeks = Math.ceil(totalCells / 7);

  const byDate = useMemo(() => {
    const map: Record<string, EventItem[]> = {};
    for (const e of events) {
      const d = e.startDate.slice(0, 10);
      (map[d] ||= []).push(e);
    }
    return map;
  }, [events]);

  const monthName = firstDay.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const prev = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  };
  const next = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  };

  const todayStr = today.toISOString().slice(0, 10);

  return (
    <div>
      {/* Month nav */}
      <div className="flex items-center justify-between mb-6">
        <button
          onClick={prev}
          className="px-4 py-2 border-2 border-foreground text-xs font-bold uppercase hover:bg-foreground hover:text-background transition-colors"
        >
          ← Prev
        </button>
        <h2 className="font-display text-3xl uppercase">{monthName}</h2>
        <button
          onClick={next}
          className="px-4 py-2 border-2 border-foreground text-xs font-bold uppercase hover:bg-foreground hover:text-background transition-colors"
        >
          Next →
        </button>
      </div>

      {/* Day-of-week headers */}
      <div className="grid grid-cols-7 border-2 border-foreground border-b-0">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div
            key={d}
            className="bg-foreground text-background text-center py-2 text-[10px] font-bold uppercase border-r border-white/10 last:border-r-0"
          >
            {d}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="border-2 border-foreground border-t-0">
        {Array.from({ length: weeks }).map((_, wi) => (
          <div key={wi} className="grid grid-cols-7 border-t border-foreground/10">
            {Array.from({ length: 7 }).map((_, di) => {
              const cellIdx = wi * 7 + di;
              const dayNum = cellIdx - startPad + 1;
              if (dayNum < 1 || dayNum > lastDay.getDate()) {
                return (
                  <div
                    key={di}
                    className="min-h-[80px] bg-stone-50 border-r border-foreground/10 last:border-r-0"
                  />
                );
              }
              const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
              const dayEvents = byDate[dateStr] ?? [];
              const isToday = dateStr === todayStr;
              return (
                <div
                  key={di}
                  className={`min-h-[80px] p-1.5 border-r border-foreground/10 last:border-r-0 ${isToday ? "bg-accent/5" : ""}`}
                >
                  <div
                    className={`text-[11px] font-bold mb-1 w-6 h-6 flex items-center justify-center ${isToday ? "bg-accent text-background rounded-none" : "text-muted-foreground"}`}
                  >
                    {dayNum}
                  </div>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, 3).map((e) => (
                      <a
                        key={e.id}
                        href={`/events/${e.slug}`}
                        className="block text-[10px] font-bold leading-tight px-1 py-0.5 bg-foreground text-background hover:bg-accent transition-colors truncate"
                        title={e.title}
                      >
                        {e.title}
                      </a>
                    ))}
                    {dayEvents.length > 3 && (
                      <div className="text-[9px] font-mono text-muted-foreground px-1">
                        +{dayEvents.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Legend */}
      <p className="mt-4 text-[10px] font-mono uppercase text-muted-foreground">
        {events.length} event{events.length !== 1 ? "s" : ""} shown · filtered by current selections
      </p>
    </div>
  );
}
