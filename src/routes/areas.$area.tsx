import { buildSeoMeta } from "@/lib/seo-meta";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ListingCard, EventCard, ArticleCard } from "@/components/cards";
import { getAreaPageData } from "@/lib/area-guides.functions";
import { img } from "@/data/seed";
import { useState } from "react";
import { SortSelect } from "@/components/SortSelect";
import { LISTING_SORTS, sortListings, type ListingSort } from "@/lib/sort-listings";

export const Route = createFileRoute("/areas/$area")({
  loader: async ({ params }) => {
    const data = await getAreaPageData({ data: { areaSlug: params.area } });
    if (!data) throw notFound();
    return data;
  },
  head: ({ loaderData }) => {
    const area = loaderData?.area ?? "";
    const intro = loaderData?.guide?.intro ?? "";
    const slug = area.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const seo = buildSeoMeta({
      title: areaTitle(area),
      description:
        intro ||
        `A local guide to ${area} in Hull: places to eat and drink, things to do, upcoming events and stories from the neighbourhood.`,
      path: `/areas/${slug}`,
      robots:
        loaderData && !loaderData.listings.length && !loaderData.events.length && !loaderData.articles.length
          ? "noindex, follow"
          : undefined,
    });
    if (!loaderData) return seo;
    const places = loaderData.listings.slice(0, 30);
    return {
      ...seo,
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Place",
            name: `${area}, Hull`,
            url: `https://www.hunow.co.uk/areas/${slug}`,
            containedInPlace: { "@type": "City", name: "Kingston upon Hull" },
          }),
        },
        ...(places.length
          ? [
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "ItemList",
                  name: `Places in ${area}, Hull`,
                  itemListElement: places.map((l, i) => ({
                    "@type": "ListItem",
                    position: i + 1,
                    url: `https://www.hunow.co.uk/places/${l.slug}`,
                    name: l.name,
                  })),
                }),
              },
            ]
          : []),
      ],
    };
  },
  notFoundComponent: () => (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 py-32 text-center">
        <h1 className="font-display text-6xl mb-4">AREA NOT FOUND</h1>
        <Link to="/areas" className="underline">
          All areas
        </Link>
      </div>
    </PublicLayout>
  ),
  component: AreaPage,
});

function AreaPage() {
  const { area, guide, imageCredit, imageSource, imageAlt, listings, events, articles } =
    Route.useLoaderData();
  const featured = listings.filter((l) => l.isFeatured || l.isHiddenGem).slice(0, 3);
  const [sort, setSort] = useState<ListingSort>("recommended");
  const rest = sortListings(listings.filter((l) => !featured.find((f) => f.id === l.id)), sort);

  return (
    <PublicLayout>
      {/* Hero */}
      <section className="relative border-b-2 border-foreground overflow-hidden">
        {guide.featuredImage ? (
          <>
            <img
              src={img(guide.featuredImage, 1400, 800)}
              alt={imageAlt || area}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-[#0B1424]/75" />
            <div className="relative max-w-7xl mx-auto px-4 py-16 md:py-24 text-background">
                            <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-4">
                {areaHeading(area)}
              </h1>
              {guide.intro && (
                <p className="text-lg max-w-2xl text-background/80 mb-4">{guide.intro}</p>
              )}
              <div className="flex flex-wrap gap-6 text-[15px] text-background/90">
                {listings.length > 0 && <span>{listings.length} {listings.length === 1 ? "place" : "places"}</span>}
                {events.length > 0 && <span>{events.length} upcoming events</span>}
                {articles.length > 0 && <span>{articles.length} stories</span>}
              </div>
            </div>
            {imageCredit && imageSource && (
              <a
                href={imageSource}
                target="_blank"
                rel="noreferrer"
                className="absolute bottom-2 right-3 text-[13px] text-background/90 underline"
              >
                Photo: {imageCredit}
              </a>
            )}
          </>
        ) : (
          <div className="max-w-7xl mx-auto px-4 py-12 md:py-20">
                        <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-4">
              {area}
            </h1>
            {guide.intro && (
              <p className="text-lg max-w-2xl text-muted-foreground mb-4">{guide.intro}</p>
            )}
            <div className="flex flex-wrap gap-6 text-[10px] font-mono uppercase text-muted-foreground">
              {listings.length > 0 && <span>{listings.length} {listings.length === 1 ? "place" : "places"}</span>}
              {events.length > 0 && <span>{events.length} upcoming events</span>}
              {articles.length > 0 && <span>{articles.length} stories</span>}
            </div>
          </div>
        )}
      </section>

      {listings.length === 0 && events.length === 0 && articles.length === 0 && (
        <section className="max-w-3xl mx-auto px-4 py-16 text-center">
          <h2 className="text-3xl font-display uppercase mb-3">Nothing listed in {area} yet</h2>
          <p className="text-muted-foreground mb-6">
            We're still adding places and stories from this part of Hull. Know somewhere we should include?
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/submit" className="bg-accent px-4 py-2.5 font-semibold">Tell us about it</Link>
            <Link to="/areas" className="border border-foreground/20 px-4 py-2.5 font-semibold">Other areas</Link>
          </div>
        </section>
      )}

      {featured.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-12 border-b border-border">
          <h2 className="text-4xl font-display uppercase mb-8">Highlights</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {featured.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}

      {events.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-12 border-b border-border">
          <h2 className="text-4xl font-display uppercase mb-8">Events in {area}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {events.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        </section>
      )}

      {rest.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-12 border-b border-border">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-4xl font-display uppercase">
              All Places in {area}
              <span className="ml-3 text-xl font-mono text-muted-foreground">({rest.length})</span>
            </h2>
            <SortSelect value={sort} options={LISTING_SORTS.filter((o) => o.value !== "area")} onChange={setSort} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {rest.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}

      {articles.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-12">
          <h2 className="text-4xl font-display uppercase mb-8">Stories about {area}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-16">
            {articles.map((a) => (
              <ArticleCard key={a.id} article={a} />
            ))}
          </div>
        </section>
      )}
    </PublicLayout>
  );
}

/** Search-style titles: people search "hull city centre", "hull old town", "hull marina". */
function areaHeading(area: string) {
  if (/hull/i.test(area)) return area;
  if (["City Centre", "Old Town", "Marina"].includes(area)) return `Hull ${area}`;
  return `${area}, Hull`;
}
function areaTitle(area: string) {
  if (area === "City Centre") return "Hull City Centre Guide: Shops, Food, Parking and What's On";
  return `${areaHeading(area)}: Things to Do, Food and Drink`;
}
