import { socialImageMeta } from "@/lib/seo-meta";
import { StoryNotes } from "@/components/StoryNotes";
import { formatTitle, clampDescription } from "@/lib/seo-meta";
import { isInSeason } from "@/lib/seasons";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useEffect } from "react";
import { NotFoundPage } from "@/components/NotFoundPage";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ArticleCard, EventCard, ListingCard } from "@/components/cards";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SaveButton } from "@/components/SaveButton";
import { ShareMenu } from "@/components/ShareMenu";
import { ReadingProgress } from "@/components/ReadingProgress";
import { ArticleContent, TableOfContents } from "@/components/ArticleContent";
import { ArticleComments } from "@/components/ArticleComments";
import { SeriesNav } from "@/components/SeriesNav";
import { useStore } from "@/lib/store";
import { addToHistory } from "@/lib/reading-history";
import { authorSlug, getAuthor } from "@/lib/authors";
import { fetchArticleBySlug } from "@/lib/content-read.functions";
import { findTaxonomy, articlePath } from "@/lib/taxonomy";
import { img, imgSrcSet } from "@/data/seed";
import { ResponsiveImage, withMinWidth } from "@/components/ResponsiveImage";
import { ArticleColumns, ArticleNewsletter } from "@/components/ArticleNewsletter";
import { PollWidget } from "@/components/PollWidget";
import { relatedForArticle } from "@/lib/related-content";
import { getArticleFaqs } from "@/lib/seo-faqs";

// Phones get the 500px photo (about 75 KB instead of 260 KB): still sharp at phone width, much faster
const HERO_SIZES = "(max-width: 640px) 166px, 100vw";
const HERO_MIN = 500;

export const Route = createFileRoute("/$taxonomy/$slug")({
  component: ArticleDetail,
  loader: async ({ params }) => {
    const article = await fetchArticleBySlug({ data: { slug: params.slug } });
    if (!article) {
      // 1. Check if there is an explicit redirect configured (e.g. /guides/the-essential-food-guide... or /eat/loaded-by-grubb)
      const { resolveRedirect } = await import("@/lib/redirects.functions");
      const fullPath = `/${params.taxonomy}/${params.slug}`;
      const match = (await resolveRedirect({ data: { path: fullPath } }).catch(() => null)) ||
                    (await resolveRedirect({ data: { path: `/${params.slug}` } }).catch(() => null));
      if (match) {
        throw redirect({ href: match.to_path, statusCode: match.permanent ? 301 : 302 });
      }

      // 2. Old site used /category/slug for listings (e.g. /eat/thieving-harrys) — try listing lookup
      const { fetchListingBySlug } = await import("@/lib/content-read.functions");
      const listing = await fetchListingBySlug({ data: { slug: params.slug } }).catch(() => null);
      if (listing) throw redirect({ href: `/places/${listing.slug}`, statusCode: 301 });

      // 3. Also try event lookup (e.g. /events/hull-fair-2026)
      const { fetchEventBySlug } = await import("@/lib/content-read.functions");
      const event = await fetchEventBySlug({ data: { slug: params.slug } }).catch(() => null);
      if (event?.status === "published")
        throw redirect({ href: `/events/${event.slug}`, statusCode: 301 });

      throw notFound();
    }

    // Redirect to canonical URL if taxonomy param doesn't match the article's subcategory
    const canonicalTaxonomy = article.subcategory ?? "stories";
    if (params.taxonomy !== canonicalTaxonomy) {
      // Permanent, so search engines move the old address's ranking to the new one
      throw redirect({ href: articlePath(article), statusCode: 301, replace: true });
    }

    const taxonomy = findTaxonomy(params.taxonomy);
    const { fetchPlaceLinks } = await import("@/lib/place-links.functions");
    const placeLinks = await fetchPlaceLinks().catch(() => []);
    return { article, taxonomy, placeLinks };
  },
  head: ({ loaderData, params }) => {
    const a = loaderData?.article;
    if (!a) return {};
    const title = formatTitle(a.seo?.title ?? a.title);
    const description = clampDescription(a.seo?.description ?? a.excerpt, a.title);
    const image = a.seo?.ogImage ?? img(a.featuredImage, 1200, 630);
    const url = articlePath(a);
    return {
      // Start fetching the cover photo straight away: it is the largest thing on a phone screen
      meta: [
        { title },
        { name: "description", content: description },
        ...(a.seo?.noIndex ? [{ name: "robots", content: "noindex,nofollow" }] : []),
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: `https://www.hunow.co.uk${url}` },
        ...socialImageMeta(image, a.featuredImageAlt),
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },

      ],
      links: [
        { rel: "canonical", href: a.seo?.canonicalUrl ?? `https://www.hunow.co.uk${url}` },
        ...(a.featuredImage
          ? [{ rel: "preload", as: "image", href: img(a.featuredImage, 1600, 760), imageSrcSet: withMinWidth(imgSrcSet(a.featuredImage, [400, 600, 800, 1200, 1600], 760), HERO_MIN), imageSizes: HERO_SIZES, fetchPriority: "high" as const }]
          : []),
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "NewsArticle",
            headline: a.title,
            description: a.excerpt,
            keywords: a.tags?.join(", "),
            image,
            datePublished: a.publishedAt,
            dateModified: a.publishedAt,
            author: {
              "@type": "Person",
              name: a.author,
              url: `https://www.hunow.co.uk/authors/${authorSlug(a.author)}`,
            },
            publisher: {
              "@type": "Organization",
              name: "HU NOW",
              url: "https://www.hunow.co.uk",
              logo: { "@type": "ImageObject", url: "https://www.hunow.co.uk/hunow.jpg" },
            },
            mainEntityOfPage: {
              "@type": "WebPage",
              "@id": `https://www.hunow.co.uk${url}`,
            },
            url: `https://www.hunow.co.uk${url}`,
          }),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: "https://www.hunow.co.uk" },
              {
                "@type": "ListItem",
                position: 2,
                name: loaderData?.taxonomy?.label ?? "Stories",
                item: loaderData?.taxonomy
                  ? `https://www.hunow.co.uk/${params.taxonomy}`
                  : "https://www.hunow.co.uk/stories",
              },
              {
                "@type": "ListItem",
                position: 3,
                name: a.title,
                item: `https://www.hunow.co.uk${url}`,
              },
            ],
          }),
        },
        ...(() => {
          const faqs = (a as any).faqs ?? getArticleFaqs(a.slug);
          if (!faqs || faqs.length === 0) return [];
          return [
            {
              type: "application/ld+json",
              children: JSON.stringify({
                "@context": "https://schema.org",
                "@type": "FAQPage",
                mainEntity: faqs.map((f: any) => ({
                  "@type": "Question",
                  name: f.question,
                  acceptedAnswer: {
                    "@type": "Answer",
                    text: f.answer,
                  },
                })),
              }),
            },
          ];
        })(),
      ],
    };
  },
  notFoundComponent: () => <NotFoundPage title="Story not found" />,
});

function ArticleDetail() {
  const { taxonomy: taxonomySlug } = Route.useParams();
  const { article: loadedArticle, taxonomy, placeLinks } = Route.useLoaderData();
  const articles = useStore((s) => s.articles);
  const events = useStore((s) => s.events);
  const listings = useStore((s) => s.listings);
  const article = loadedArticle;
  if (!article) throw notFound();

  useEffect(() => {
    addToHistory({
      kind: "article",
      id: article.id,
      slug: article.slug,
      title: article.title,
      subcategory: article.subcategory,
    });
  }, [article.id]);

  const seriesArticles = article.series
    ? articles.filter((a) => a.series === article.series && a.status === "published")
    : [];
  const {
    articles: related,
    events: relatedEvents,
    listings: relatedPlaces,
  } = relatedForArticle({
    article,
    articles,
    events,
    listings,
  });

  const entities = [
    ...placeLinks,
    ...events.map((e) => ({ name: e.title, path: `/events/${e.slug}` })),
    ...articles
      .filter((a) => a.id !== article.id)
      .map((a) => ({ name: a.title, path: articlePath(a) })),
  ];

  return (
    <PublicLayout>
      <ReadingProgress />
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          ...(taxonomy
            ? [{ label: taxonomy.label, to: `/${taxonomySlug}` as "/" }]
            : [{ label: article.category }]),
          { label: article.title },
        ]}
      />
      <article>
        <div className="w-full max-h-[68vh] aspect-[21/9] bg-muted overflow-hidden">
          <ResponsiveImage
            id={article.featuredImage}
            alt={article.featuredImageAlt ?? article.title}
            width={1600}
            height={760}
            loading="eager"
            fetchPriority="high"
            sizes={HERO_SIZES}
            minWidth={HERO_MIN}
            className="w-full h-full object-cover"
          />
        </div>
        {article.imageCredit && (
          <p className="max-w-7xl mx-auto px-5 pt-2 text-right text-[13px] text-muted-foreground">
            Photo:{" "}
            {article.imageCreditUrl ? (
              <a href={article.imageCreditUrl} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                {article.imageCredit}
              </a>
            ) : (
              article.imageCredit
            )}
          </p>
        )}
        <ArticleColumns>
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="kicker">{article.category}</span>
            {article.editorialBadge && (
              <span className="px-2.5 py-1 bg-amber-500/10 border border-amber-500/40 text-amber-800 dark:text-amber-400 font-mono text-[11px] font-semibold uppercase tracking-wider rounded-sm">
                ★ {article.editorialBadge}
              </span>
            )}
            {article.series && seriesArticles.length > 0 && (
              <a
                href={`/series/${article.series.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                className="font-mono text-[11px] uppercase text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors"
              >
                {article.series}
                {article.seriesOrder &&
                  ` · Part ${article.seriesOrder} of ${seriesArticles.length}`}
              </a>
            )}
          </div>
          <h1 className="font-editorial text-4xl md:text-[3.35rem] font-semibold leading-[1.08] tracking-[-0.025em] mb-5 text-balance">
            {article.title}
          </h1>
          <p className="font-editorial text-xl md:text-[1.45rem] text-muted-foreground mb-8 leading-snug">
            {article.excerpt}
          </p>

          <StoryNotes {...article} />
          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-border py-4 mb-10">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground">
              <span>
                By{" "}
                <a
                  href={`/authors/${authorSlug(article.author)}`}
                  className="font-semibold text-foreground hover:underline decoration-accent decoration-2 underline-offset-4"
                >
                  {article.author}
                </a>
              </span>
              <span aria-hidden="true">·</span>
              <time dateTime={article.publishedAt}>
                {new Date(article.publishedAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </time>
              <span aria-hidden="true">·</span>
              <span>{article.readingMinutes} min read</span>
              {article.verifiedDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-foreground">Checked {article.verifiedDate}</span>
                </>
              )}
            </div>
            <div className="no-print flex items-center gap-2">
              <SaveButton
                kind="story"
                id={article.id}
                slug={article.slug}
                title={article.title}
                className="px-3 py-2 sm:py-1.5 border border-border bg-card text-xs font-medium hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
              />
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${article.title} https://www.hunow.co.uk${articlePath(article)}`)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 sm:py-1.5 border border-border bg-card text-xs font-medium hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
                title="Share via WhatsApp"
              >
                WhatsApp
              </a>
              <ShareMenu
                title={article.title}
                text={article.excerpt}
                className="px-3 py-2 sm:py-1.5 border border-border bg-card text-xs font-medium hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
              />
            </div>
          </div>
          {/hull[-\s]fair/i.test(`${article.slug} ${article.title}`) && (
            <aside className="mb-10 flex flex-col gap-4 bg-muted border-l-[6px] border-accent p-6 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-accent">
                  {isInSeason("hull-fair", new Date().toISOString())
                    ? "Part of our Hull Fair 2026 guide"
                    : "From our Hull Fair guide"}
                </div>
                <div className="mt-1 text-xl font-bold tracking-tight">
                  {isInSeason("hull-fair", new Date().toISOString())
                    ? "Dates, opening times and the interactive map"
                    : "Hull Fair 2026 has finished. Look back, or check for 2027 dates"}
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <a
                  href="/hull-fair"
                  className="bg-foreground px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest text-background transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  Full guide
                </a>
                <a
                  href="/hull-fair-map"
                  className="border border-foreground px-4 py-2.5 text-[11px] font-bold uppercase tracking-widest transition-colors hover:bg-foreground hover:text-background"
                >
                  Open the map
                </a>
              </div>
            </aside>
          )}
          {seriesArticles.length > 1 && (
            <SeriesNav current={article} seriesArticles={seriesArticles} />
          )}
          <TableOfContents content={article.content} />
          <ArticleContent content={article.content} entities={entities} excerpt={article.excerpt} />
          {article.tags.length > 0 && (
            <div className="mt-10 flex flex-wrap gap-2">
              {article.tags.map((tag: string) => (
                <a
                  key={tag}
                  href={`/tag/${encodeURIComponent(tag.toLowerCase())}`}
                  className="px-3 py-2.5 sm:py-1.5 border border-foreground/20 text-[10px] font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  #{tag}
                </a>
              ))}
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <ShareMenu title={article.title} text={article.excerpt} />
            <SaveButton
              kind="story"
              id={article.id}
              slug={article.slug}
              title={article.title}
              subcategory={article.subcategory}
            />
          </div>
          {article.isSponsored && (
            <div className="mt-12 p-6 border-2 border-accent bg-accent/5 font-mono text-xs uppercase">
              Sponsored by {article.sponsorName}
            </div>
          )}
          {article.pollId && (
            <div className="my-10">
              <div className="font-mono text-[10px] uppercase tracking-widest text-accent mb-3">
                Reader poll
              </div>
              <PollWidget pollId={article.pollId} />
            </div>
          )}
          {(() => {
            const faqs = (article as any).faqs ?? getArticleFaqs(article.slug);
            if (!faqs || faqs.length === 0) return null;
            return (
              <div className="my-12 border-t-2 border-foreground pt-8">
                <div className="text-[10px] font-mono uppercase tracking-widest text-accent mb-2">
                  Quick Answers & FAQs
                </div>
                <h3 className="font-display text-2xl md:text-3xl uppercase mb-6">
                  Frequently Asked Questions
                </h3>
                <div className="divide-y divide-border border-b border-border">
                  {faqs.map((f: any, i: number) => (
                    <details key={i} className="py-4 group" open={i === 0}>
                      <summary className="font-bold text-base md:text-lg cursor-pointer flex items-center justify-between list-none text-foreground group-hover:text-accent transition-colors">
                        <span>{f.question}</span>
                        <span className="text-xl font-mono ml-4 text-muted-foreground group-open:rotate-45 transition-transform">
                          +
                        </span>
                      </summary>
                      <p className="mt-3 text-sm md:text-base text-muted-foreground leading-relaxed">
                        {f.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Author Box */}
          {(() => {
            const authorData = getAuthor(article.author);
            return (
              <div className="my-10 p-6 bg-card border-2 border-foreground/15 flex items-start gap-4 md:gap-5 shadow-sm">
                {authorData.avatarUrl ? (
                  <img
                    src={authorData.avatarUrl}
                    alt={authorData.name}
                    className="w-14 h-14 rounded-full object-cover shrink-0 border border-border"
                  />
                ) : (
                  <div className="w-14 h-14 rounded-full bg-accent/20 border border-accent/40 flex items-center justify-center font-bold text-accent text-xl shrink-0">
                    {authorData.name[0]}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-bold text-base text-foreground">{authorData.name}</span>
                    <span className="text-xs text-accent font-medium">{authorData.role}</span>
                    {authorData.locationNote && (
                      <span className="text-[10px] font-mono text-muted-foreground">
                        📍 {authorData.locationNote}
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground leading-relaxed">
                    {authorData.bio}
                  </p>
                  {authorData.socialHandle && (
                    <span className="mt-2 inline-block text-[10px] font-mono text-foreground/70">
                      Contact: {authorData.socialHandle}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}

          <div className="lg:hidden">
            <ArticleNewsletter variant="inline" />
          </div>
          <ArticleComments articleId={article.id} />
        </ArticleColumns>
      </article>
      {related.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-16 border-t border-border">
          <h2 className="text-4xl font-display uppercase mb-8">Related Reads</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8 lg:gap-12">
            {related.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        </section>
      )}
      {(relatedEvents.length > 0 || relatedPlaces.length > 0) && (
        <section className="max-w-7xl mx-auto px-4 py-16 border-t border-border">
          <h2 className="text-4xl font-display uppercase mb-2">Keep Exploring</h2>
          <p className="text-sm text-muted-foreground mb-8">
            Related events and places from the directory.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {relatedEvents.map((e) => (
              <EventCard key={e.id} event={e} imageAspect="aspect-[4/3]" />
            ))}
            {relatedPlaces.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}
    </PublicLayout>
  );
}
