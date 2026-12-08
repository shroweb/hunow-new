import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { z } from "zod";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ListingCard } from "@/components/cards";
import { useStore } from "@/lib/store";
import { buildSeoMeta } from "@/lib/seo-meta";
import { SortSelect } from "@/components/SortSelect";
import { LISTING_SORTS, sortListings } from "@/lib/sort-listings";
import { pageNumbers } from "@/lib/pagination";

const PLACES_PER_PAGE = 12;

export const Route = createFileRoute("/places")({
  validateSearch: z.object({
    page: z.number().int().positive().safe().optional().catch(undefined),
    category: z.string().optional().catch(undefined),
    gems: z.literal(true).optional().catch(undefined),
    independent: z.literal(true).optional().catch(undefined),
    sort: z.enum(["az", "za", "area", "category"]).optional().catch(undefined),
  }),
  loader: async ({ location }) => {
    if (location.pathname.replace(/\/$/, "") !== "/places") return { initialListings: null };
    try {
      const { getStoreFromDatabase } = await import("@/lib/store.functions");
      const store = await getStoreFromDatabase();
      return { initialListings: store.listings };
    } catch {
      return { initialListings: null };
    }
  },
  head: ({ params, match, loaderData }) => {
    if ((params as { slug?: string })?.slug) return {};
    const { page = 1, category, gems, independent, sort } = match.search;
    const hasFilters = Boolean(category || gems || independent || sort);
    const lastPage = Math.ceil((loaderData?.initialListings?.length ?? 0) / PLACES_PER_PAGE);
    const indexable = !hasFilters && (page === 1 || page <= lastPage);
    return buildSeoMeta({
      title: page > 1 ? `Places in Hull, Page ${page}` : "Places in Hull — Independent Business & Venues Directory",
      description:
        "Browse Kingston upon Hull's finest independent businesses, restaurants, cafes, pubs, cultural attractions and hidden gems across East Yorkshire.",
      path: page > 1 && indexable ? `/places?page=${page}` : "/places",
      robots: indexable ? undefined : "noindex, follow",
    });
  },
  component: Places,
});


function Places() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname !== "/places") return <Outlet />;

  return <PlacesIndex />;
}

function PlacesIndex() {
  const { initialListings } = Route.useLoaderData();
  const storeListings = useStore((s) => s.listings);
  const listings = initialListings?.length ? initialListings : storeListings;
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { category: cat = "All", gems: gemsOnly, independent: indyOnly, sort = "recommended" } = search;
  const changeFilters = (filters: Partial<typeof search>) =>
    void navigate({ search: { ...search, ...filters, page: undefined }, resetScroll: false });
  // Filters are the categories places actually use, most common first, so none is ever empty
  const CATS = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of listings) if (l.category) counts.set(l.category, (counts.get(l.category) ?? 0) + 1);
    return ["All", ...[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)];
  }, [listings]);
  const filtered = useMemo(
    () =>
      sortListings(
        listings.filter(
          (l) =>
            (cat === "All" || l.category === cat) &&
            (!gemsOnly || l.isHiddenGem) &&
            (!indyOnly || l.isIndependent),
        ),
        sort,
      ),
    [listings, cat, gemsOnly, indyOnly, sort],
  );

  const totalPages = Math.ceil(filtered.length / PLACES_PER_PAGE);
  const page = Math.min(search.page ?? 1, Math.max(totalPages, 1));
  const start = (page - 1) * PLACES_PER_PAGE;
  const visiblePlaces = filtered.slice(start, start + PLACES_PER_PAGE);

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 py-12 md:py-20 border-b border-border">
                <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-6">Places</h1>
        <p className="text-xl max-w-2xl">Where to eat, drink, shop and explore across the city.</p>
      </section>
      <section className="max-w-7xl mx-auto px-4 py-6 border-b border-border flex flex-wrap gap-2 items-center">
        {CATS.map((c) => (
          <button
            key={c}
            aria-pressed={cat === c}
            onClick={() => changeFilters({ category: c === "All" ? undefined : c })}
            className={`px-3.5 py-2.5 sm:py-2 text-[11px] font-bold uppercase tracking-wide ${cat === c ? "bg-accent text-background" : "border border-foreground/20"}`}
          >
            {c}
          </button>
        ))}
        <button
          aria-pressed={Boolean(gemsOnly)}
          onClick={() => changeFilters({ gems: gemsOnly ? undefined : true })}
          className={`ml-2 px-3.5 py-2.5 sm:py-2 text-[11px] font-bold uppercase tracking-wide ${gemsOnly ? "bg-foreground text-background" : "border border-foreground/20"}`}
        >
          Hidden Gems
        </button>
        <button
          aria-pressed={Boolean(indyOnly)}
          onClick={() => changeFilters({ independent: indyOnly ? undefined : true })}
          className={`px-3.5 py-2.5 sm:py-2 text-[11px] font-bold uppercase tracking-wide ${indyOnly ? "bg-foreground text-background" : "border border-foreground/20"}`}
        >
          Independent
        </button>
      </section>
      <div id="places-results" className="max-w-7xl mx-auto scroll-mt-24 px-4 pt-6 flex items-center justify-between gap-4">
        <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
          {totalPages > 1
            ? `${start + 1}–${start + visiblePlaces.length} of ${filtered.length} places`
            : `${filtered.length} ${filtered.length === 1 ? "place" : "places"}`}
        </p>
        <SortSelect value={sort} options={LISTING_SORTS} onChange={(value) => changeFilters({ sort: value === "recommended" ? undefined : value })} />
      </div>
      <section className="max-w-7xl mx-auto px-4 pt-8 pb-12">
        {filtered.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-display text-4xl uppercase mb-3">No places match those filters</p>
            <button
              type="button"
              onClick={() => changeFilters({ category: undefined, gems: undefined, independent: undefined })}
              className="mt-3 bg-foreground px-6 py-3 text-xs font-bold uppercase tracking-widest text-background hover:bg-accent hover:text-accent-foreground transition-colors"
            >
              Show all places
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-12">
            {visiblePlaces.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        )}
        {totalPages > 1 && (
          <nav aria-label="Places pagination" className="mt-12 flex items-center justify-center gap-3 border-t border-border pt-8">
            <div className="flex flex-1 justify-end">
              {page > 1 && (
                <Link
                  to="/places"
                  search={{ ...search, page: page === 2 ? undefined : page - 1 }}
                  hash="places-results"
                  aria-label="Previous page"
                  className="border border-foreground/25 px-3 py-2 text-sm font-semibold hover:bg-foreground hover:text-background"
                >
                  ← Previous
                </Link>
              )}
            </div>
            <span className="sr-only">Page {page} of {totalPages}</span>
            <ol className="flex shrink-0 flex-wrap items-center justify-center gap-1">
              {pageNumbers(page, totalPages).map((n, i) =>
                n === null ? (
                  <li key={`gap-${i}`} aria-hidden="true" className="px-1 text-sm text-muted-foreground">…</li>
                ) : (
                  <li key={n}>
                    <Link
                      to="/places"
                      search={{ ...search, page: n === 1 ? undefined : n }}
                      hash="places-results"
                      aria-label={`Page ${n}`}
                      aria-current={n === page ? "page" : undefined}
                      className={`inline-flex min-w-9 justify-center px-2.5 py-2 text-sm font-semibold ${n === page ? "bg-foreground text-background" : "hover:bg-muted"}`}
                    >
                      {n}
                    </Link>
                  </li>
                ),
              )}
            </ol>
            <div className="flex flex-1">
              {page < totalPages && (
                <Link
                  to="/places"
                  search={{ ...search, page: page + 1 }}
                  hash="places-results"
                  aria-label="Next page"
                  className="border border-foreground/25 px-3 py-2 text-sm font-semibold hover:bg-foreground hover:text-background"
                >
                  Next →
                </Link>
              )}
            </div>
          </nav>
        )}
      </section>
    </PublicLayout>
  );
}

