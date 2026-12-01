import { formatTitle } from "@/lib/seo-meta";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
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
import { img } from "@/data/seed";
import { subscribeNewsletter } from "@/lib/public.functions";
import { getArticleFaqs } from "@/lib/seo-faqs";

export const Route = createFileRoute("/stories/$slug")({
  component: StoryDetail,
  loader: async ({ params }) => {
    const article = await fetchArticleBySlug({ data: { slug: params.slug } });
    if (!article) throw notFound();
    // Redirect to canonical subcategory URL if the article has one
    if (article.subcategory) {
      throw redirect({ to: articlePath(article), replace: true });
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
    return { article, related };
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
  const { article: loadedArticle, related: loaderRelated } = Route.useLoaderData();
  const article = loadedArticle;
  if (!article) throw notFound();

  const related = loaderRelated.articles;
  const relatedEvents = loaderRelated.events;
  const relatedPlaces = loaderRelated.listings;

  const entities = [
    ...relatedPlaces.map((l) => ({ name: l.name, path: `/places/${l.slug}` })),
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
          <img
            src={img(article.featuredImage, 1600, 760)}
            alt={article.title}
            width={1600}
            height={760}
            loading="eager"
            fetchPriority="high"
            decoding="async"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="max-w-[680px] mx-auto px-5 py-10 md:py-14">
          <div className="mb-4">
            <span className="kicker">{article.category}</span>
          </div>
          <h1 className="font-editorial text-4xl md:text-[3.35rem] font-semibold leading-[1.08] tracking-[-0.025em] mb-5 text-balance">
            {article.title}
          </h1>
          <p className="font-editorial text-xl md:text-[1.45rem] text-muted-foreground mb-8 leading-snug">
            {article.excerpt}
          </p>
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
          <InlineNewsletterSignup />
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

function InlineNewsletterSignup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setStatus("loading");
    try {
      await subscribeNewsletter({ data: { email, segments: ["events", "offers"] } });
      setStatus("done");
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="my-12 border-2 border-foreground p-8">
      <div className="font-mono text-[10px] uppercase tracking-widest text-accent mb-2">
        Hull's weekly digest
      </div>
      <h3 className="font-display text-3xl uppercase leading-none mb-2">Stay in the loop</h3>
      <p className="text-sm text-muted-foreground mb-5">
        Events, offers and stories — straight to your inbox, every week.
      </p>
      {status === "done" ? (
        <p className="text-sm font-bold text-accent">You're in. Check your inbox.</p>
      ) : (
        <form onSubmit={onSubmit} className="flex gap-2 flex-wrap">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="your@email.com"
            required
            className="flex-1 min-w-0 bg-white border-2 border-foreground px-4 py-2.5 font-mono text-sm focus:outline-none"
          />
          <button
            type="submit"
            disabled={status === "loading"}
            className="bg-foreground text-background px-6 py-2.5 font-bold uppercase tracking-widest text-xs hover:bg-accent transition-colors disabled:opacity-50"
          >
            {status === "loading" ? "Subscribing…" : "Subscribe"}
          </button>
          {status === "error" && (
            <p className="w-full text-xs text-red-600 font-mono mt-1">
              Something went wrong — try again.
            </p>
          )}
        </form>
      )}
    </div>
  );
}
