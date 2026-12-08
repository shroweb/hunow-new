import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { AdSlot } from "@/components/AdSlot";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ArticleCard } from "@/components/cards";
import { PaginationControls } from "@/components/PaginationControls";
import { CardGridSkeleton } from "@/components/CardSkeleton";
import { fetchPagedArticles } from "@/lib/content-read.functions";
import { SortSelect } from "@/components/SortSelect";

const STORY_SORTS = [
  { value: "newest", label: "Newest" },
  { value: "oldest", label: "Oldest" },
  { value: "az", label: "Title A–Z" },
] as const;
type StorySort = (typeof STORY_SORTS)[number]["value"];
import { buildSeoMeta } from "@/lib/seo-meta";
import type { Article } from "@/types";

const PER_PAGE = 12;
// Page 1 of the default view shows a lead story above the 12-card grid
const LEAD = 1;

export const Route = createFileRoute("/stories")({
  // First page of stories is rendered on the server, so visitors and search engines see it immediately
  loader: async ({ location }) => {
    if (location.pathname.replace(/\/$/, "") !== "/stories") return { initial: null, categories: [] };
    try {
      const { getTaxonomy } = await import("@/lib/taxonomy-config.functions");
      const [res, taxonomy] = await Promise.all([
        fetchPagedArticles({
          data: { page: 1, limit: PER_PAGE + LEAD, status: "published" },
        }),
        getTaxonomy().catch(() => ({}) as Record<string, string[]>),
      ]);
      const rawCategories = (taxonomy?.article_categories as string[] | undefined) ?? [
        "Culture",
        "Eat & Drink",
        "Interviews",
        "Independent Business",
        "Hidden Gems",
        "Guides",
      ];
      return {
        initial: { items: res.items as Article[], totalCount: res.totalCount },
        categories: ["All", ...rawCategories],
      };
    } catch {
      return {
        initial: null,
        categories: [
          "All",
          "Culture",
          "Eat & Drink",
          "Interviews",
          "Independent Business",
          "Hidden Gems",
          "Guides",
        ],
      };
    }
  },
  head: ({ params }) => {
    if ((params as { slug?: string })?.slug) return {};
    return buildSeoMeta({
      title: "Stories & Culture in Hull — HU NOW Magazine",
      description:
        "Editorial stories, food reviews, artist interviews, and independent business features from across Kingston upon Hull and East Yorkshire.",
      path: "/stories",
    });
  },
  component: Stories,
});

const DEFAULT_CATS = [
  "All",
  "Culture",
  "Eat & Drink",
  "Interviews",
  "Independent Business",
  "Hidden Gems",
  "Guides",
];

function Stories() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname !== "/stories") return <Outlet />;

  return <StoriesIndex />;
}

function StoriesIndex() {
  const { initial, categories } = Route.useLoaderData() as {
    initial: { items: Article[]; totalCount: number } | null;
    categories?: string[];
  };
  const filterCategories = (
    categories && categories.length > 0 ? categories : DEFAULT_CATS
  ).filter((c) => c.toLowerCase() !== "stories");
  const skipFirstFetch = useRef(!!initial);
  const [articles, setArticles] = useState<Article[]>(initial ? initial.items : []);
  const [totalCount, setTotalCount] = useState(initial ? initial.totalCount : 0);
  const [loading, setLoading] = useState(!initial);
  const [loadFailed, setLoadFailed] = useState(false);

  const [cat, setCat] = useState("All");
  const [sort, setSort] = useState<StorySort>("newest");
  const [page, setPage] = useState(1);

  const lead = cat === "All" && sort === "newest" ? LEAD : 0;

  useEffect(() => {
    setPage(1);
  }, [cat, sort]);

  useEffect(() => {
    if (skipFirstFetch.current) {
      skipFirstFetch.current = false;
      return;
    }
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    fetchPagedArticles({
      data: {
        category: cat === "All" ? undefined : cat,
        page,
        limit: page === 1 ? PER_PAGE + lead : PER_PAGE,
        offset: page === 1 ? 0 : (page - 1) * PER_PAGE + lead,
        status: "published",
        sort,
      },
    })
      .then((res) => {
        if (!active) return;
        setArticles(res.items);
        setTotalCount(res.totalCount);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        if (active) {
          setLoadFailed(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [cat, page, sort, lead]);

  const totalPages = Math.ceil(Math.max(totalCount - lead, 0) / PER_PAGE);

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 py-12 md:py-20 border-b border-border">
                <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-6">Stories</h1>
        <p className="text-xl max-w-2xl">Interviews, guides and dispatches from across the city.</p>
      </section>
      <section className="max-w-7xl mx-auto px-4 py-6 border-b border-border">
        <div className="flex flex-wrap gap-2">
          {filterCategories.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`px-3.5 py-2.5 sm:py-2 text-[11px] font-bold uppercase tracking-wide ${cat === c ? "bg-accent text-background" : "border border-foreground/20"}`}
            >
              {c}
            </button>
          ))}
        </div>
      </section>
      <div className="max-w-7xl mx-auto px-4 pt-6 flex items-center justify-between gap-4">
        <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
          {totalCount} {totalCount === 1 ? "story" : "stories"}
        </p>
        <SortSelect value={sort} options={STORY_SORTS} onChange={setSort} />
      </div>
      <section className="max-w-7xl mx-auto px-4 pt-8 pb-12">
        <div className="mb-10">
          <AdSlot placement="Homepage Inline Banner" />
        </div>
        {loading && articles.length === 0 ? (
          <CardGridSkeleton label="Loading stories" />
        ) : loadFailed ? (
          <div className="py-20 text-center font-mono text-sm uppercase text-muted-foreground">
            Stories could not be loaded. Please refresh and try again.
          </div>
        ) : articles.length === 0 ? (
          <div className="py-20 text-center">
            <p className="font-editorial text-3xl md:text-4xl font-semibold mb-3">
              No stories in this category yet
            </p>
            <button
              type="button"
              onClick={() => setCat("All")}
              className="mt-3 btn-ink"
            >
              Show all stories
            </button>
          </div>
        ) : (
          <div className={loading ? "opacity-50 pointer-events-none transition-opacity" : ""}>
            {page === 1 && cat === "All" && sort === "newest" && articles.length > 0 && (
              <div className="mb-14 pb-14 border-b border-border">
                <a
                  href={articles[0].subcategory ? `/${articles[0].subcategory}/${articles[0].slug}` : `/stories/${articles[0].slug}`}
                  className="group grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
                >
                  <div className="lg:col-span-7 aspect-[16/10] bg-muted overflow-hidden">
                    <img
                      src={articles[0].featuredImage?.startsWith("/") || articles[0].featuredImage?.startsWith("http") ? articles[0].featuredImage : `https://images.unsplash.com/${articles[0].featuredImage}?auto=format&fit=crop&w=1200&h=750&q=80`}
                      alt={articles[0].title}
                      width={1200}
                      height={750}
                      loading="eager"
                      fetchPriority="high"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <div className="kicker mb-3">Lead Story · {articles[0].category}</div>
                    <h2 className="font-editorial text-3xl md:text-4xl font-semibold leading-[1.12] tracking-[-0.02em] mb-4">
                      <span className="hl">{articles[0].title}</span>
                    </h2>
                    <p className="text-base md:text-lg text-muted-foreground leading-relaxed line-clamp-3 mb-5">
                      {articles[0].excerpt}
                    </p>
                    <div className="font-mono text-xs text-muted-foreground">
                      {articles[0].author} · {articles[0].readingMinutes || 5} min read
                    </div>
                  </div>
                </a>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-16">
              {(page === 1 && cat === "All" && sort === "newest" ? articles.slice(1) : articles).map((a) => (
                <ArticleCard key={a.id} article={a} />
              ))}
            </div>
            <PaginationControls
              page={page}
              totalPages={totalPages}
              total={totalCount}
              perPage={PER_PAGE}
              firstPageExtra={lead}
              onPrev={() => setPage((p) => p - 1)}
              onNext={() => setPage((p) => p + 1)}
            />
          </div>
        )}
      </section>

      {/* Evergreen Editorial Mission & City Dispatch Overview */}
      <section className="border-t border-border bg-card/40 py-16 px-4">
        <div className="max-w-4xl mx-auto space-y-10">
          <div>
            <div className="text-[10px] font-mono uppercase text-accent mb-2">
              HU NOW
            </div>
            <h2 className="text-3xl md:text-5xl font-display uppercase tracking-tight mb-4">
              About our stories
            </h2>
            <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
              Guides and stories about Hull and East Yorkshire, from the Old Town and the docks to
              Newland Avenue and Princes Avenue.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 border-y border-border py-8">
            <div>
              <h3 className="text-base font-bold uppercase mb-2">Food & Drink Dispatches</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                In-depth chef interviews, bakery spotlights, and no-nonsense reviews exploring the
                city's street food markets, independent roasteries, and dockside seafood spots.
              </p>
            </div>
            <div>
              <h3 className="text-base font-bold uppercase mb-2">Creative & Cultural Voices</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Studio visits with regional painters, printmakers, musicians, and theatre producers
                documenting Hull's fiercely independent creative energy.
              </p>
            </div>
            <div>
              <h3 className="text-base font-bold uppercase mb-2">Neighbourhood Guides</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Curated walking guides, architectural secrets, and historical essays uncovering the
                hidden stories behind Hull’s landmark buildings and public spaces.
              </p>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
