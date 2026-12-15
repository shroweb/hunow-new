import { sanitizeHtml } from "@/lib/sanitize";
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
  Outlet,
  useRouterState,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { NotFoundPage } from "@/components/NotFoundPage";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ArticleCard, EventCard, ListingCard } from "@/components/cards";
import {
  articleMatchesTaxonomy,
  eventMatchesTaxonomy,
  findTaxonomy,
  listingMatchesTaxonomy,
} from "@/lib/taxonomy";
import { AdSlot } from "@/components/AdSlot";
import { buildSeoMeta } from "@/lib/seo-meta";

export const Route = createFileRoute("/$taxonomy")({
  loader: async ({ params, location }) => {
    if (params.taxonomy === "feed") {
      throw redirect({ href: "/feed.articles.rss", statusCode: 301 });
    }
    if (params.taxonomy === "events") {
      throw redirect({ href: "/whats-on", statusCode: 301 });
    }
    if (params.taxonomy === "freedom-fest") {
      throw redirect({ href: "/freedom-festival", statusCode: 301 });
    }
    if (params.taxonomy === "pride-in-hull") {
      throw redirect({ href: "/hull-pride", statusCode: 301 });
    }
    if (params.taxonomy === "humber-sesh") {
      throw redirect({ href: "/humber-street-sesh", statusCode: 301 });
    }
    if (params.taxonomy === "christmas-lights") {
      throw redirect({ href: "/christmas-lights-switch-on", statusCode: 301 });
    }
    if (params.taxonomy === "food-and-drink") {
      throw redirect({ href: "/eat", statusCode: 301 });
    }
    const taxonomy = findTaxonomy(params.taxonomy);
    if (!taxonomy) {
      // 1. Check if there is an explicit redirect configured (e.g. /hull-fair-2025...)
      const { resolveRedirect } = await import("@/lib/redirects.functions");
      const match = await resolveRedirect({ data: { path: `/${params.taxonomy}` } }).catch(
        () => null,
      );
      if (match) {
        throw redirect({ href: match.to_path, statusCode: match.permanent ? 301 : 302 });
      }

      // 2. Old site used bare top-level slugs (e.g. /hull-secret-history) — try article lookup
      const { fetchArticleBySlug } = await import("@/lib/content-read.functions");
      const article = await fetchArticleBySlug({ data: { slug: params.taxonomy } }).catch(
        () => null,
      );
      if (article?.status === "published") {
        const { articlePath } = await import("@/lib/taxonomy");
        throw redirect({ href: articlePath(article), statusCode: 301 });
      }

      // 3. Try event lookup (e.g. /hull-fair-2026)
      const { fetchEventBySlug } = await import("@/lib/content-read.functions");
      const event = await fetchEventBySlug({ data: { slug: params.taxonomy } }).catch(() => null);
      if (event?.status === "published") {
        throw redirect({ href: `/events/${event.slug}`, statusCode: 301 });
      }

      // 4. Try listing lookup
      const { fetchListingBySlug } = await import("@/lib/content-read.functions");
      const listing = await fetchListingBySlug({ data: { slug: params.taxonomy } }).catch(
        () => null,
      );
      if (listing) {
        throw redirect({ href: `/places/${listing.slug}`, statusCode: 301 });
      }

      throw notFound();
    }
    // A story inside this section (/pubs/<slug>) loads its own data: send nothing extra to the phone
    if (location.pathname.replace(/\/$/, "") !== `/${params.taxonomy}`) {
      return { taxonomy, articles: [], events: [], listings: [] };
    }
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    const today = new Date().toISOString().slice(0, 10);
    // Only what this page shows, and cards don't need the full story text
    return {
      taxonomy,
      articles: (store?.articles ?? [])
        .filter((a) => a.status === "published" && articleMatchesTaxonomy(a, taxonomy))
        .map(({ content: _content, ...card }) => ({ ...card, content: "" })),
      events: (store?.events ?? []).filter(
        (e) => e.status === "published" && (e.endDate || e.startDate) >= today && eventMatchesTaxonomy(e, taxonomy),
      ),
      listings: (store?.listings ?? []).filter((l) => listingMatchesTaxonomy(l, taxonomy)),
    };
  },
  head: ({ loaderData, params }) => {
    // If on a child story route (params has slug), let the child route provide head metadata
    if ((params as { slug?: string })?.slug) return {};
    const taxonomy = loaderData?.taxonomy ?? findTaxonomy(params.taxonomy);
    if (!taxonomy) return {};
    const now = new Date().toISOString().slice(0, 10);
    const hasContent =
      !loaderData ||
      loaderData.articles.some((a) => a.status === "published" && articleMatchesTaxonomy(a, taxonomy)) ||
      loaderData.listings.some((l) => listingMatchesTaxonomy(l, taxonomy)) ||
      loaderData.events.some(
        (e) =>
          e.status === "published" &&
          (e.endDate || e.startDate) >= now &&
          eventMatchesTaxonomy(e, taxonomy),
      );
    const seo = buildSeoMeta({
      title: taxonomy.seoTitle ?? `${taxonomy.label} in Hull & East Yorkshire`,
      description: taxonomy.description,
      path: `/${taxonomy.slug}`,
      robots: hasContent ? undefined : "noindex, follow",
    });
    if (!taxonomy.faqs?.length) return seo;
    return {
      ...seo,
      scripts: [
        ...((seo as { scripts?: object[] }).scripts ?? []),
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: taxonomy.faqs.map((f) => ({
              "@type": "Question",
              name: f.question,
              acceptedAnswer: { "@type": "Answer", text: f.answer },
            })),
          }),
        },
      ],
    };
  },
  component: TaxonomyPage,
  notFoundComponent: () => <NotFoundPage title="Page not found" />,
});

function TaxonomyPage() {
  const {
    taxonomy,
    articles: loaderArticles,
    events: loaderEvents,
    listings: loaderListings,
  } = Route.useLoaderData();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const todayIso = new Date().toISOString().slice(0, 10);
  const articles = (loaderArticles ?? [])
    .filter((article) => article.status === "published")
    .filter((article) => articleMatchesTaxonomy(article, taxonomy));
  const events = (loaderEvents ?? [])
    .filter((event) => event.status === "published")
    .filter((event) => eventMatchesTaxonomy(event, taxonomy))
    .filter((event) => (event.endDate || event.startDate) >= todayIso);
  const listings = (loaderListings ?? []).filter((listing) =>
    listingMatchesTaxonomy(listing, taxonomy),
  );
  const total = articles.length + events.length + listings.length;
  const hasCompactDirectory = articles.length > 0 && listings.length > 0 && listings.length <= 2;
  const title = taxonomy.h1 ?? (taxonomy.slug === "eat" ? "Food & drink in Hull" : taxonomy.label);
  const sections = [
    { id: "category-stories", count: articles.length, singular: "story", plural: "stories" },
    { id: "category-places", count: listings.length, singular: "place", plural: "places" },
    { id: "category-events", count: events.length, singular: "event", plural: "events" },
  ].filter((section) => section.count > 0);

  if (pathname !== `/${taxonomy.slug}`) return <Outlet />;

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 pt-8 md:pt-12 pb-6">
        <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-6">
          {title}
        </h1>
        <p className="text-base md:text-lg max-w-2xl text-muted-foreground leading-relaxed">
          {taxonomy.description}
        </p>
        {taxonomy.intro && (
          <div
            className="mt-4 max-w-2xl space-y-3 text-base text-muted-foreground leading-relaxed [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-foreground"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(taxonomy.intro) }}
          />
        )}
        {sections.length > 0 && (
          <nav aria-label="On this page" className="mt-5 flex flex-wrap gap-2">
            {sections.map(({ id, count, singular, plural }) => (
              <a
                key={id}
                href={`#${id}`}
                className="inline-flex min-h-11 items-center gap-2 border border-border px-3 py-2 text-sm font-medium hover:border-foreground hover:bg-accent transition-colors"
              >
                {count} {count === 1 ? singular : plural}
              </a>
            ))}
          </nav>
        )}
        {taxonomy.slug === "eat" && (
          <nav
            aria-label="Explore food and drink"
            className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm"
          >
            {[
              { slug: "restaurants", label: "Restaurants" },
              { slug: "lunch", label: "Lunch & cafés" },
              { slug: "takeaways", label: "Takeaways" },
              { slug: "drink", label: "Pubs & bars" },
            ].map((item) => (
              <Link
                key={item.slug}
                to="/$taxonomy"
                params={{ taxonomy: item.slug }}
                className="inline-flex min-h-11 items-center underline decoration-accent decoration-2 underline-offset-4 hover:decoration-foreground"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </section>

      <div className="max-w-7xl mx-auto px-4 pb-6 empty:hidden">
        <AdSlot placement={`${taxonomy.label} Category`} />
      </div>

      {events.length > 0 && (
        <TaxonomySection title="Events" id="category-events">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        </TaxonomySection>
      )}

      {listings.length > 0 && !hasCompactDirectory && (
        <TaxonomySection title="Places" id="category-places">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
            {listings.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </TaxonomySection>
      )}

      {hasCompactDirectory ? (
        <div className="max-w-7xl mx-auto px-4 pt-4 pb-12 grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-8 lg:gap-10">
          <section id="category-stories" className="min-w-0 scroll-mt-28">
            <h2 className="text-2xl font-bold mb-5">Stories & guides</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-9">
              {articles.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          </section>
          <aside
            id="category-places"
            className="min-w-0 scroll-mt-28 lg:border-l lg:border-border lg:pl-8"
          >
            <h2 className="text-2xl font-bold mb-5">Places to explore</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-8">
              {listings.map((listing) => (
                <ListingCard key={listing.id} listing={listing} />
              ))}
            </div>
            <Link
              to="/places"
              className="inline-flex min-h-11 items-center mt-5 text-sm font-semibold underline decoration-accent decoration-2 underline-offset-4"
            >
              Browse the Hull directory
            </Link>
          </aside>
        </div>
      ) : articles.length > 0 ? (
        <TaxonomySection title="Stories & guides" id="category-stories">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-9">
            {articles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        </TaxonomySection>
      ) : null}

      {total === 0 && (
        <section className="max-w-7xl mx-auto px-4 py-8 mb-10">
          <h2 className="text-2xl font-bold mb-2">More to discover</h2>
          <p className="text-muted-foreground max-w-xl mb-4">
            Nothing has been published in this section yet. Explore our latest stories or find
            somewhere to visit.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/stories" className="btn-accent">
              Read the latest stories
            </Link>
            <Link
              to="/places"
              className="inline-flex items-center min-h-11 px-4 border border-border font-medium"
            >
              Explore places
            </Link>
          </div>
        </section>
      )}
      {taxonomy.faqs?.length ? (
        <section className="max-w-3xl mx-auto px-4 pb-14" aria-labelledby="category-faqs">
          <h2 id="category-faqs" className="text-2xl md:text-3xl font-display uppercase mb-4">
            Questions people ask
          </h2>
          <div className="divide-y divide-border border-y border-border">
            {taxonomy.faqs.map((f) => (
              <details key={f.question} className="py-4 group">
                <summary className="cursor-pointer font-semibold list-none flex justify-between gap-4">
                  {f.question}
                  <span aria-hidden="true" className="group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-2 text-muted-foreground leading-relaxed">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>
      ) : null}
    </PublicLayout>
  );
}

function TaxonomySection({
  title,
  id,
  children,
}: {
  title: string;
  id: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="max-w-7xl mx-auto px-4 pt-4 pb-10 scroll-mt-28">
      <h2 className="text-2xl font-bold mb-5">{title}</h2>
      {children}
    </section>
  );
}
