import { socialImageMeta } from "@/lib/seo-meta";
import { StoryNotes } from "@/components/StoryNotes";
import { formatTitle } from "@/lib/seo-meta";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { fetchArticleBySlug } from "@/lib/content-read.functions";
import { articlePath } from "@/lib/taxonomy";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ArticleCard, EventCard, ListingCard } from "@/components/cards";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SaveButton } from "@/components/SaveButton";
import { ShareMenu } from "@/components/ShareMenu";
import { ReadingProgress } from "@/components/ReadingProgress";
import { ArticleContent, TableOfContents } from "@/components/ArticleContent";
import { ArticleComments } from "@/components/ArticleComments";
import { img, imgSrcSet } from "@/data/seed";
import { ResponsiveImage, withMinWidth } from "@/components/ResponsiveImage";
import { ArticleColumns, ArticleNewsletter } from "@/components/ArticleNewsletter";
import { getArticleFaqs } from "@/lib/seo-faqs";

// Phones get the 500px photo (about 75 KB instead of 260 KB): still sharp at phone width, much faster
const HERO_SIZES = "(max-width: 640px) 166px, 100vw";
const HERO_MIN = 500;

export const Route = createFileRoute("/stories/$slug")({
  component: StoryDetail,
  loader: async ({ params }) => {
    const article = await fetchArticleBySlug({ data: { slug: params.slug } });
    if (!article) throw notFound();
    // Redirect to canonical subcategory URL if the article has one
    if (article.subcategory) {
      throw redirect({ href: articlePath(article), statusCode: 301, replace: true });
    }
    const { fetchRelatedForArticle } = await import("@/lib/content-read.functions");
    const related = await fetchRelatedForArticle({
      data: {
        articleId: article.id,
        category: article.category,
        subcategory: article.subcategory || "",
        title: article.title,
      },
    }).catch(() => ({ articles: [], events: [], listings: [] }));
    const { fetchPlaceLinks } = await import("@/lib/place-links.functions");
    const placeLinks = await fetchPlaceLinks().catch(() => []);
    return { article, related, placeLinks };
  },
  head: ({ loaderData, params }) => {
    const a = loaderData?.article;
    if (!a) return {};
    const title = formatTitle(a.seo?.title ?? a.title);
    const description = a.seo?.description ?? a.excerpt;
    const image = a.seo?.ogImage ?? img(a.featuredImage, 1200, 630);
    const url = `/stories/${params.slug}`;
    return {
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
        // Start fetching the cover photo straight away: it is the largest thing on a phone screen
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
            headline: title,
            description,
            image,
            datePublished: a.publishedAt,
            dateModified: a.publishedAt,
            author: { "@type": "Person", name: a.author },
            publisher: {
              "@type": "Organization",
              name: "HU NOW",
              url: "https://www.hunow.co.uk",
              logo: {
                "@type": "ImageObject",
                url: "https://www.hunow.co.uk/hunow.jpg",
              },
            },
            url: `https://www.hunow.co.uk${url}`,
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
  notFoundComponent: () => (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 py-32 text-center">
        <h1 className="font-display text-6xl mb-4">STORY NOT FOUND</h1>
        <Link to="/stories" className="underline">
          Back to Stories
        </Link>
      </div>
    </PublicLayout>
  ),
});

function StoryDetail() {
  const { article: loadedArticle, related: loaderRelated, placeLinks } = Route.useLoaderData();
  const article = loadedArticle;
  if (!article) throw notFound();

  const related = loaderRelated.articles;
  const relatedEvents = loaderRelated.events;
  const relatedPlaces = loaderRelated.listings;

  const entities = [
    ...placeLinks,
    ...relatedEvents.map((e) => ({ name: e.title, path: `/events/${e.slug}` })),
    ...related.map((a) => ({ name: a.title, path: articlePath(a) })),
  ];

  return (
    <PublicLayout>
      <ReadingProgress />
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          { label: "Stories", to: "/stories" },
          { label: article.category },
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
        <ArticleColumns>
          <div className="mb-4">
            <span className="kicker">{article.category}</span>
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
                By <span className="font-semibold text-foreground">{article.author}</span>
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
            </div>
            <div className="no-print flex items-center gap-2">
              <SaveButton
                kind="story"
                id={article.id}
                slug={article.slug}
                title={article.title}
                className="px-3 py-1.5 border border-border bg-card text-xs font-medium hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
              />
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${article.title} https://www.hunow.co.uk/stories/${article.slug}`)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-border bg-card text-xs font-medium hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
                title="Share via WhatsApp"
              >
                WhatsApp
              </a>
              <ShareMenu
                title={article.title}
                text={article.excerpt}
                className="px-3 py-1.5 border border-border bg-card text-xs font-medium hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
              />
            </div>
          </div>
          <TableOfContents content={article.content} />
          <ArticleContent content={article.content} entities={entities} excerpt={article.excerpt} />
          <div className="lg:hidden">
            <ArticleNewsletter variant="inline" />
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <ShareMenu title={article.title} text={article.excerpt} />
            <SaveButton kind="story" id={article.id} slug={article.slug} title={article.title} />
          </div>
          {article.isSponsored && (
            <div className="mt-12 p-6 border-2 border-accent bg-accent/5 font-mono text-xs uppercase">
              Sponsored by {article.sponsorName}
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
          <ArticleComments articleId={article.id} />
        </ArticleColumns>
      </article>
      {related.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-16 border-t border-border">
          <h2 className="text-4xl font-display uppercase mb-8">Related Reads</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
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
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            {relatedEvents.map((e) => (
              <EventCard key={e.id} event={e} />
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
