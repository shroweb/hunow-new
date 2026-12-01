import { formatTitle, clampDescription } from "@/lib/seo-meta";
import { isInSeason } from "@/lib/seasons";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
import { img } from "@/data/seed";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import { subscribeNewsletter } from "@/lib/public.functions";
import { PollWidget } from "@/components/PollWidget";
import { relatedForArticle } from "@/lib/related-content";
import { getArticleFaqs } from "@/lib/seo-faqs";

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
      throw redirect({
        to: articlePath(article),
        replace: true,
      });
    }

    const taxonomy = findTaxonomy(params.taxonomy);
    return { article, taxonomy };
  },
  head: ({ loaderData, params }) => {
    const a = loaderData?.article;
    if (!a) return {};
    const title = formatTitle(a.seo?.title ?? a.title);
    const description = clampDescription(a.seo?.description ?? a.excerpt, a.title);
    const image = a.seo?.ogImage ?? img(a.featuredImage, 1200, 630);
    const url = articlePath(a);
    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(a.seo?.noIndex ? [{ name: "robots", content: "noindex,nofollow" }] : []),
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "article" },
        { property: "og:url", content: `https://www.hunow.co.uk${url}` },
        { property: "og:image", content: image },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: a.seo?.canonicalUrl ?? `https://www.hunow.co.uk${url}` }],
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
            author: { "@type": "Person", name: a.author },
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
                name: "Stories",
                item: "https://www.hunow.co.uk/stories",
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
  const { article: loadedArticle, taxonomy } = Route.useLoaderData();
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
    ...listings.map((l) => ({ name: l.name, path: `/places/${l.slug}` })),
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
          ...(taxonomy ? [{ label: taxonomy.eyebrow, to: `/${taxonomySlug}` as "/" }] : []),
          { label: article.category },
          { label: article.title },
        ]}
      />
      <article>
        <div className="w-full max-h-[68vh] aspect-[21/9] bg-muted overflow-hidden">
          <ResponsiveImage
            id={article.featuredImage}
            alt={article.title}
            width={1600}
            height={760}
            loading="eager"
            fetchPriority="high"
            sizes="100vw"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="max-w-[680px] mx-auto px-5 py-10 md:py-14">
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

          {/* In-Person Verification Badge */}
          {(article.verifiedDate || article.verifiedNote) && (
            <div className="mb-6 p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 rounded text-xs flex items-start gap-3">
              <span className="text-base leading-none">✓</span>
              <div>
                <span className="font-bold uppercase tracking-wider text-[10px] block font-mono">
                  Verified in person by HU NOW {article.verifiedDate ? `· ${article.verifiedDate}` : ""}
                </span>
                {article.verifiedNote && (
                  <p className="mt-1 text-xs text-foreground/80 leading-relaxed">{article.verifiedNote}</p>
                )}
              </div>
            </div>
          )}

          {/* Exact Price Check Badge */}
          {article.priceCheck && (
            <div className="mb-6 p-4 bg-card border border-border text-xs flex flex-wrap items-center justify-between gap-3 font-mono shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-sm">💷</span>
                <span className="font-bold uppercase text-[10px] tracking-wider text-muted-foreground">Price Check:</span>
              </div>
              <span className="font-bold text-foreground">{article.priceCheck}</span>
            </div>
          )}

          {/* Honest Verdict Box */}
          {article.honestVerdict &&
            (article.honestVerdict.theGood ||
              article.honestVerdict.theCatch ||
              article.honestVerdict.proTip) && (
              <div className="mb-8 border-2 border-foreground bg-card p-5 md:p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-border">
                  <span className="text-lg">⚖️</span>
                  <h3 className="font-display uppercase text-lg tracking-wide text-foreground">
                    The Honest Verdict: What Shines & What to Skip
                  </h3>
                </div>
                <div className="grid md:grid-cols-2 gap-4 text-xs leading-relaxed">
                  {article.honestVerdict.theGood && (
                    <div className="p-3.5 bg-emerald-500/5 border border-emerald-500/20 rounded">
                      <div className="font-mono font-bold uppercase text-[10px] text-emerald-600 dark:text-emerald-400 mb-1">
                        🟢 The Best Bit
                      </div>
                      <p className="text-foreground/90">{article.honestVerdict.theGood}</p>
                    </div>
                  )}
                  {article.honestVerdict.theCatch && (
                    <div className="p-3.5 bg-amber-500/5 border border-amber-500/20 rounded">
                      <div className="font-mono font-bold uppercase text-[10px] text-amber-600 dark:text-amber-400 mb-1">
                        🟡 The Catch / What to Expect
                      </div>
                      <p className="text-foreground/90">{article.honestVerdict.theCatch}</p>
                    </div>
                  )}
                </div>
                {article.honestVerdict.proTip && (
                  <div className="p-3 bg-accent/10 border border-accent/20 rounded text-xs flex items-start gap-2.5">
                    <span className="text-accent text-sm">💡</span>
                    <div>
                      <span className="font-mono font-bold uppercase text-[10px] text-accent block">
                        Local Pro-Tip
                      </span>
                      <p className="text-foreground/90 mt-0.5">{article.honestVerdict.proTip}</p>
                    </div>
                  </div>
                )}
              </div>
            )}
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

          <NewsletterStrip />
          <ArticleComments articleId={article.id} />
        </div>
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

function NewsletterStrip() {
  const [email, setEmail] = useState("");
  const [done, setDone] = useState(false);
  const KEY = "hunow:nl_strip_dismissed";

  const [visible, setVisible] = useState(false);
  useEffect(() => {
    setVisible(!localStorage.getItem(KEY));
  }, []);

  if (!visible) return null;

  function dismiss() {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* quota */
    }
    setVisible(false);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    try {
      await subscribeNewsletter({ data: { email, segments: [] } });
    } catch {
      /* ignore */
    }
    setDone(true);
    dismiss();
  }

  return (
    <div className="my-10 bg-white px-8 py-8 border-2 border-foreground/10">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-widest text-accent mb-2">
            Newsletter
          </div>
          <p className="font-display text-2xl uppercase leading-tight">
            The best of Hull, every Thursday.
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            Events, food guides and hidden gems — straight to your inbox.
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="text-foreground/30 hover:text-foreground text-2xl leading-none shrink-0 mt-1"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
      {done ? (
        <p className="font-bold text-accent">You're in. See you Thursday.</p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col sm:flex-row gap-2 max-w-md">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-label="Your email address"
            placeholder="your@email.com"
            className="flex-1 bg-background border-2 border-foreground/20 px-4 py-3 font-mono text-sm focus:outline-none focus:border-foreground"
          />
          <button
            type="submit"
            className="bg-foreground text-background px-6 py-3 font-bold uppercase tracking-widest text-xs hover:bg-accent hover:text-foreground transition-colors whitespace-nowrap"
          >
            Subscribe
          </button>
        </form>
      )}
    </div>
  );
}
