import { socialImageMeta } from "@/lib/seo-meta";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState, useEffect, useRef, type FormEvent } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { ListingCard, EventCard, PlaceImageFallback } from "@/components/cards";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SaveButton } from "@/components/SaveButton";
import { ShareMenu } from "@/components/ShareMenu";
import { Gallery } from "@/components/Lightbox";
import { openStatus, formatWeek, isComingSoon } from "@/lib/hours";
import { addToHistory } from "@/lib/reading-history";
import { fetchListingBySlug } from "@/lib/content-read.functions";
import { articlePath, categoryHub } from "@/lib/taxonomy";
import { autoLink } from "@/lib/autolink";
import { sanitizeHtml, escapeAttr } from "@/lib/sanitize";
import {
  getListingReviews,
  submitReview,
  deleteReview,
  type Review,
} from "@/lib/reviews.functions";
import { getCurrentUser } from "@/lib/auth.functions";
import { claimListing } from "@/lib/business.functions";
import { img } from "@/data/seed";
import { ResponsiveImage } from "@/components/ResponsiveImage";
import { clampDescription, formatTitle } from "@/lib/seo-meta";
import type { Listing } from "@/types";

export const Route = createFileRoute("/places/$slug")({
  component: PlaceDetail,
  loader: async ({ params }) => {
    const listing = await fetchListingBySlug({ data: { slug: params.slug } });
    if (!listing) throw notFound();
    const { fetchListingUpdates, fetchRelatedForListing } = await import(
      "@/lib/content-read.functions"
    );
    const [reviews, user, updates, related] = await Promise.all([
      getListingReviews({ data: { listingId: listing.id } }).catch(() => [] as Review[]),
      getCurrentUser().catch(() => null),
      fetchListingUpdates({ data: { listingId: listing.id } }).catch(() => []),
      fetchRelatedForListing({
        data: {
          listingId: listing.id,
          category: listing.category,
          area: listing.area,
          name: listing.name,
          slug: listing.slug,
          relatedArticleIds: listing.relatedArticleIds,
        },
      }).catch(() => ({ articles: [], events: [], listings: [] })),
    ]);
    return { listing, reviews, user, updates, related };
  },
  head: ({ loaderData, params }) => {
    const l = loaderData?.listing;
    if (!l) return {};
    const title = formatTitle(l.seo?.title ?? `${l.name}, ${l.area}: ${l.category}`);
    const description = clampDescription(l.seo?.description ?? l.description, l.name);
    const image = l.seo?.ogImage ?? img(l.featuredImage, 1200, 630);
    const url = `/places/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(l.seo?.noIndex ? [{ name: "robots", content: "noindex, follow" }] : []),
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "place" },
        { property: "og:url", content: `https://www.hunow.co.uk${url}` },
        ...socialImageMeta(image),
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },

      ],
      links: [
        { rel: "canonical", href: l.seo?.canonicalUrl ?? `https://www.hunow.co.uk${url}` },
        { rel: "stylesheet", href: "/leaflet/leaflet.css" },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify((() => {
            const lowerCat = (l.category || "").toLowerCase();
            let businessType = "LocalBusiness";
            if (lowerCat.includes("restaurant") || lowerCat.includes("dining")) businessType = "Restaurant";
            else if (lowerCat.includes("pub") || lowerCat.includes("bar") || lowerCat.includes("brewery") || lowerCat.includes("tavern")) businessType = "BarOrPub";
            else if (lowerCat.includes("cafe") || lowerCat.includes("coffee")) businessType = "CafeOrCoffeeShop";
            else if (lowerCat.includes("attraction") || lowerCat.includes("museum") || lowerCat.includes("gallery")) businessType = "TouristAttraction";
            else if (lowerCat.includes("venue") || lowerCat.includes("music") || lowerCat.includes("theatre")) businessType = "MusicVenue";

            return {
              "@context": "https://schema.org",
              "@type": businessType,
              name: l.name,
              description: l.description,
              image,
              url: l.website ?? `https://www.hunow.co.uk${url}`,
              sameAs: [l.website, l.instagram].filter(Boolean),
              telephone: l.phone,
              priceRange: l.priceRange,
              currenciesAccepted: "GBP",
              address: {
                "@type": "PostalAddress",
                streetAddress: l.address || "Kingston upon Hull",
                addressLocality: "Hull",
                addressRegion: "East Riding of Yorkshire",
                addressCountry: "GB",
              },
              areaServed: {
                "@type": "AdministrativeArea",
                name: "Kingston upon Hull",
              },
              geo:
                l.latitude != null
                  ? { "@type": "GeoCoordinates", latitude: l.latitude, longitude: l.longitude }
                  : undefined,
              openingHours: isComingSoon(l) ? undefined : l.openingHours,
            };
          })()),
        },
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            itemListElement: [
              { "@type": "ListItem", position: 1, name: "Home", item: "https://www.hunow.co.uk" },
              ...(categoryHub(l.category)
                ? [{ "@type": "ListItem", position: 2, name: categoryHub(l.category)!.label, item: `https://www.hunow.co.uk${categoryHub(l.category)!.path}` }]
                : [{ "@type": "ListItem", position: 2, name: "Places", item: "https://www.hunow.co.uk/places" }]),
              { "@type": "ListItem", position: 3, name: l.name, item: `https://www.hunow.co.uk${url}` },
            ],
          }),
        },
      ],
    };
  },
  notFoundComponent: () => (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 py-32 text-center">
        <h1 className="font-display text-6xl mb-4">PLACE NOT FOUND</h1>
        <Link to="/places" className="underline">
          Back to Places
        </Link>
      </div>
    </PublicLayout>
  ),
});

function firstSentence(text: string): string {
  return text.match(/^[\s\S]{30,}?[.!?](?=\s|$)/)?.[0] ?? text;
}

function PlaceDetail() {
  const { slug } = Route.useParams();
  const {
    listing: loadedListing,
    reviews: initialReviews,
    user,
    updates,
    related,
  } = Route.useLoaderData();
  const listing = loadedListing;
  if (!listing) throw notFound();

  const relatedArticles = related.articles;
  const nearbyEvents = related.events;
  const similar = related.listings;

  const entities = [
    ...similar.map((l) => ({ name: l.name, path: `/places/${l.slug}` })),
    ...nearbyEvents.map((e) => ({ name: e.title, path: `/events/${e.slug}` })),
    ...relatedArticles.map((a) => ({ name: a.title, path: articlePath(a) })),
  ];
  const restOfDescription = listing.description.slice(firstSentence(listing.description).length).trim();
  const linkedDescription = autoLink(restOfDescription, entities);

  useEffect(() => {
    addToHistory({ kind: "place", id: listing.id, slug: listing.slug, title: listing.name });
  }, [listing.id]);
  const directionsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${listing.name} ${listing.address}`)}`;
  const mapLinkUrl = listing.mapUrl || directionsUrl;
  const status = isComingSoon(listing)
    ? { open: false, label: "Coming soon" }
    : openStatus(listing.hours);
  const week = formatWeek(isComingSoon(listing) ? undefined : listing.hours);
  const gallery =
    listing.gallery && listing.gallery.length > 0 ? listing.gallery : [listing.featuredImage];

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          { label: "Places", to: "/places" },
          categoryHub(listing.category)
            ? { label: categoryHub(listing.category)!.label, to: categoryHub(listing.category)!.path }
            : { label: listing.category },
          { label: listing.name },
        ]}
      />

      <section className="max-w-7xl mx-auto px-4 py-8 md:py-10 border-b-2 border-foreground">
        <div className="grid grid-cols-1 md:grid-cols-[minmax(240px,380px)_1fr] gap-8 lg:gap-12 items-center">
          <div className="max-w-[380px]">
            <div className="aspect-[4/3] md:aspect-[4/5] bg-muted overflow-hidden border border-border">
              {listing.featuredImage ? (
              <ResponsiveImage
                id={listing.featuredImage}
                alt={`${listing.name} – ${listing.category} in ${listing.area}`}
                width={800}
                height={800}
                loading="eager"
                fetchPriority="high"
                sizes="(max-width: 767px) 92vw, 380px"
                className="w-full h-full object-cover"
              />
              ) : (
                <div className="relative h-full w-full">
                  <PlaceImageFallback listing={listing} />
                </div>
              )}
            </div>
            {listing.featuredImage && listing.imageCredit && (
              <p className="pt-2 text-[12px] text-muted-foreground">
                Photo:{" "}
                {listing.imageCreditUrl ? (
                  <a
                    href={listing.imageCreditUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-2"
                  >
                    {listing.imageCredit}
                  </a>
                ) : (
                  listing.imageCredit
                )}
              </p>
            )}
          </div>
          <div className="min-w-0">
            <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <span>{listing.category}</span>
              <span className="text-foreground/25">/</span>
              <span>{listing.area}</span>
              {listing.isIndependent && (
                <>
                  <span className="text-foreground/25">/</span>
                  <span>Independent</span>
                </>
              )}
              <span
                className={`px-2.5 py-1.5 leading-none ${status.open ? "bg-[oklch(0.58_0.15_145)] text-background" : "border border-foreground/30 text-foreground"}`}
              >
                {status.label}
              </span>
            </div>
            <h1 className="text-5xl md:text-7xl font-display uppercase leading-[0.9] mb-5">
              {listing.name}
            </h1>
            <p className="text-lg md:text-xl leading-relaxed text-muted-foreground max-w-3xl mb-7">
              {firstSentence(listing.description)}
            </p>

            <div className="flex flex-wrap gap-3">
              <a
                href={directionsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center px-5 bg-foreground text-background text-xs font-bold uppercase tracking-widest hover:bg-accent transition-colors"
              >
                Get Directions
              </a>
              {listing.guideUrl && (
                <a
                  href={listing.guideUrl}
                  className="inline-flex h-12 items-center px-5 border-2 border-foreground text-xs font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  {listing.guideLabel || "Read our guide"}
                </a>
              )}
              {listing.forHire && listing.hireUrl && (
                <a
                  href={listing.hireUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center px-5 border-2 border-foreground text-xs font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  Venue hire
                </a>
              )}
              {listing.website && (
                <a
                  href={listing.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-12 items-center px-5 border-2 border-foreground text-xs font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  Visit Website
                </a>
              )}
              {listing.instagram && (
                <a
                  href={listing.instagram}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-12 items-center px-5 border-2 border-foreground text-xs font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  Instagram
                </a>
              )}
              {listing.phone && (
                <a
                  href={`tel:${listing.phone}`}
                  className="inline-flex h-12 items-center px-5 border-2 border-foreground text-xs font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
                >
                  Call
                </a>
              )}
              <SaveButton
                kind="place"
                id={listing.id}
                slug={listing.slug}
                title={listing.name}
                className="inline-flex h-12 items-center px-5 border-2 border-foreground text-xs font-bold uppercase tracking-widest transition-colors hover:bg-foreground hover:text-background"
              />
              <ShareMenu
                title={listing.name}
                text={listing.description}
                className="inline-flex h-12 items-center px-5 border-2 border-foreground text-xs font-bold uppercase tracking-widest hover:bg-foreground hover:text-background transition-colors"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Body — two columns: info card + about */}
      <section className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Sidebar info card */}
        <aside className="lg:col-span-4 lg:order-2">
          <div className="lg:sticky lg:top-24 space-y-6">
            <div className="border border-border bg-card">
              <div className="bg-foreground text-background px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wider">
                The Details
              </div>
              <dl className="divide-y divide-foreground/10 font-mono text-xs">
                <InfoRow label="Address" value={listing.address} />
                <InfoRow label="Area" value={listing.area} />
                {week.length > 0 ? (
                  <div className="px-4 py-3">
                    <dt className="uppercase text-muted-foreground mb-1">Hours</dt>
                    <dd
                      className={`text-[11px] font-bold mb-2 ${status.open ? "text-[oklch(0.58_0.15_145)]" : ""}`}
                    >
                      {status.label}
                    </dd>
                    <dl className="space-y-0.5">
                      {week.map((d) => (
                        <div key={d.label} className="flex justify-between">
                          <dt className="text-muted-foreground">{d.label}</dt>
                          <dd className="font-bold">{d.value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                ) : (
                  <InfoRow label="Hours" value={listing.openingHours} />
                )}
                {listing.phone && <InfoRow label="Phone" value={listing.phone} />}
                {listing.email && <InfoRow label="Email" value={listing.email} />}
                {listing.website && (
                  <div className="px-4 py-3">
                    <dt className="uppercase text-muted-foreground mb-1">Website</dt>
                    <dd className="font-bold break-all">
                      <a
                        href={listing.website}
                        target="_blank"
                        rel="noreferrer"
                        className="underline hover:text-accent"
                      >
                        {listing.website.replace(/^https?:\/\//, "")}
                      </a>
                    </dd>
                  </div>
                )}
                {listing.instagram && (
                  <div className="px-4 py-3">
                    <dt className="uppercase text-muted-foreground mb-1">Instagram</dt>
                    <dd className="font-bold break-all">
                      <a
                        href={listing.instagram}
                        target="_blank"
                        rel="noreferrer"
                        className="underline hover:text-accent"
                      >
                        @{listing.instagram.replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/.*$/, "")}
                      </a>
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {relatedArticles.length > 0 && (
              <section aria-labelledby="listing-related-stories" className="border-2 border-foreground bg-background">
                <h2 id="listing-related-stories" className="bg-foreground px-4 py-2 text-xs font-bold uppercase tracking-widest text-background">
                  Related stories
                </h2>
                <ul className="divide-y divide-border">
                  {relatedArticles.map((article) => (
                    <li key={article.id}>
                      <a
                        href={articlePath(article)}
                        className="block px-4 py-3 text-sm font-semibold underline decoration-accent underline-offset-4 hover:bg-muted"
                      >
                        {article.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="border-2 border-foreground bg-background overflow-hidden">
              <div className="flex items-center justify-between gap-3 bg-foreground text-background px-4 py-2">
                <div className="text-[10px] font-bold uppercase tracking-widest">Map</div>
                <a
                  href={mapLinkUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] font-bold uppercase tracking-widest underline"
                >
                  Open in Maps →
                </a>
              </div>
              <ListingMap listing={listing} />
            </div>

            <Link
              to="/submit"
              className="block text-center px-4 py-2.5 text-xs text-muted-foreground hover:text-foreground underline underline-offset-4 transition-colors"
            >
              Spot an error? Suggest an edit
            </Link>
            <ClaimListingPanel
              listingId={listing.id}
              user={user}
              owned={Boolean(user && user.id === listing.ownerUserId)}
              hasOwner={Boolean(listing.ownerUserId)}
            />
          </div>
        </aside>

        {/* Main content */}
        <div className="lg:col-span-8 lg:order-1 space-y-10">

          <div>
            <h2 className="text-3xl font-display uppercase border-b-2 border-foreground pb-2 mb-4">
              About
            </h2>
            {restOfDescription ? (
              <p
                className="mb-4 text-lg leading-relaxed [&_a]:font-medium [&_a]:underline [&_a]:decoration-accent [&_a]:underline-offset-4 [&_a:hover]:decoration-current [&_a:focus-visible]:outline-2"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(linkedDescription) }}
              />
            ) : (
              <p className="text-lg leading-relaxed mb-4">
                {listing.name} is in {listing.area}
                {listing.address ? `, at ${listing.address}` : ""}.
              </p>
            )}
            {listing.tags && listing.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-3">
                {listing.tags.map((tag: string) => (
                  <Link
                    key={tag}
                    to="/tag/$tag"
                    params={{ tag: encodeURIComponent(tag.toLowerCase()) }}
                    className="px-3 py-1 text-[11px] font-bold uppercase tracking-wide border border-foreground/20 hover:bg-foreground/5 transition-colors"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {gallery.length > 1 && (
            <div>
              <h2 className="text-3xl font-display uppercase border-b border-border pb-2 mb-4">
                Photos
              </h2>
              <Gallery images={gallery} alt={listing.name} />
            </div>
          )}

          <div>
            <h2 className="text-3xl font-display uppercase border-b border-border pb-2 mb-4">
              At a Glance
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <Stat label="Category" value={listing.category} />
              <Stat label="Area" value={listing.area} />
              {listing.priceRange && <Stat label="Price" value={listing.priceRange} />}
              {listing.isIndependent && <Stat label="Ownership" value="Independent" />}
              {listing.isHiddenGem && <Stat label="Editorial Pick" value="Hidden Gem" />}
            </div>
          </div>

          {updates && updates.length > 0 && (
            <div className="mt-8 pt-8 border-t border-border space-y-3">
              <h2 className="text-2xl font-display uppercase">From the owner</h2>
              {updates.map((u) => (
                <div key={u.id} className="border-l-2 border-accent pl-4 py-1">
                  <p className="text-sm">{u.body}</p>
                  <p className="font-mono text-[10px] text-muted-foreground mt-1">
                    {new Date(u.createdAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </p>
                </div>
              ))}
            </div>
          )}

          <ReviewsSection
            listingId={listing.id}
            initialReviews={initialReviews ?? []}
            user={user}
          />
        </div>
      </section>

      {nearbyEvents.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-12 border-t-2 border-foreground">
          <h2 className="text-4xl font-display uppercase mb-2">Nearby in {listing.area}</h2>
          <p className="text-sm text-muted-foreground mb-8">
            Events near {listing.name}.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {nearbyEvents.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        </section>
      )}

      {similar.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-16 border-t-2 border-foreground">
          <h2 className="text-4xl font-display uppercase mb-8">Similar Places</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {similar.map((l) => (
              <ListingCard key={l.id} listing={l} />
            ))}
          </div>
        </section>
      )}
    </PublicLayout>
  );
}

function ClaimListingPanel({
  listingId,
  user,
  owned,
  hasOwner,
}: {
  listingId: string;
  user: { id: string; name: string } | null;
  owned: boolean;
  hasOwner: boolean;
}) {
  const [message, setMessage] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [status, setStatus] = useState("");

  if (owned) {
    return (
      <Link
        to="/business/listings"
        className="block text-center px-4 py-3 border-2 border-accent bg-accent/10 text-[10px] font-bold uppercase tracking-widest hover:bg-accent hover:text-background transition-colors"
      >
        Manage this listing
      </Link>
    );
  }

  if (hasOwner) return null;

  if (!user) {
    return (
      <div className="border-2 border-foreground bg-white p-4">
        <div className="font-mono text-[10px] uppercase text-muted-foreground mb-2">
          Own this business?
        </div>
        <Link
          to="/sign-in"
          search={{ redirect: windowSafePath() }}
          className="font-bold text-xs uppercase underline"
        >
          Sign in to claim it
        </Link>
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setStatus("Sending...");
        void claimListing({ data: { listingId, message, proofUrl } })
          .then(() => setStatus("Claim sent for review"))
          .catch((error) => setStatus(error instanceof Error ? error.message : "Unable to claim."));
      }}
      className="border-2 border-foreground bg-white p-4 space-y-3"
    >
      <div>
        <div className="font-mono text-[10px] uppercase text-muted-foreground mb-1">
          Own this business?
        </div>
        <p className="text-xs text-muted-foreground">
          Claim it to manage basic listing details from your account.
        </p>
      </div>
      <textarea
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        rows={3}
        maxLength={1000}
        aria-label="Your role at the business"
        placeholder="Tell us your role at the business"
        className="w-full border border-foreground/30 bg-background p-3 text-xs font-mono"
      />
      <input
        value={proofUrl}
        onChange={(event) => setProofUrl(event.target.value)}
        maxLength={500}
        aria-label="Proof link (optional)"
        placeholder="Optional proof link, e.g. website admin page or Companies House"
        className="w-full border border-foreground/30 bg-background p-3 text-xs font-mono"
      />
      <button
        type="submit"
        className="w-full bg-foreground text-background px-4 py-3 text-[10px] font-bold uppercase tracking-widest hover:bg-accent transition-colors"
      >
        Claim this listing
      </button>
      {status && <p className="text-xs font-bold">{status}</p>}
    </form>
  );
}

function windowSafePath() {
  if (typeof window === "undefined") return "/business/listings";
  return window.location.pathname;
}

function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => onChange(n)}
          className={`text-2xl leading-none ${n <= value ? "text-accent" : "text-foreground/20"} hover:text-accent transition-colors`}
        >
          ★
        </button>
      ))}
    </div>
  );
}

function ReviewsSection({
  listingId,
  initialReviews,
  user,
}: {
  listingId: string;
  initialReviews: Review[];
  user: { id: string; name: string } | null;
}) {
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const avgRating =
    reviews.length > 0
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 10) / 10
      : null;
  const userReview = user ? reviews.find((r) => r.userId === user.id) : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await submitReview({ data: { listingId, rating, body: body.trim() || undefined } });
      const fresh = await getListingReviews({ data: { listingId } });
      setReviews(fresh);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reviewId: string) => {
    await deleteReview({ data: { reviewId } }).catch(() => {});
    setReviews((prev) => prev.filter((r) => r.id !== reviewId));
  };

  return (
    <div>
      <div className="flex items-baseline gap-4 border-b border-border pb-2 mb-6">
        <h2 className="text-3xl font-display uppercase">Local Tips &amp; Reviews</h2>
        {avgRating && (
          <span className="font-mono text-sm text-muted-foreground">
            {avgRating} / 5 · {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
          </span>
        )}
      </div>

      {user && !userReview && (
        <form
          onSubmit={handleSubmit}
          className="border-2 border-foreground p-5 mb-8 space-y-4 bg-white"
        >
          <div className="text-[10px] font-mono uppercase font-bold tracking-widest">
            Leave a review
          </div>
          <StarPicker value={rating} onChange={setRating} />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            maxLength={1000}
            aria-label="Your review (optional)"
            placeholder="What did you think? (optional)"
            className="w-full border-2 border-foreground px-4 py-3 font-mono text-sm bg-background focus:outline-none resize-none"
          />
          {error && <p className="text-sm font-bold text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-3 bg-foreground text-background text-xs font-bold uppercase tracking-widest hover:bg-accent transition-colors disabled:opacity-50"
          >
            {submitting ? "Submitting..." : "Submit review"}
          </button>
        </form>
      )}

      {!user && (
        <p className="mb-6 text-sm text-muted-foreground">
          <a href="/sign-in" className="font-bold underline hover:text-accent">
            Sign in
          </a>{" "}
          to leave a review.
        </p>
      )}

      {reviews.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reviews yet — be the first.</p>
      ) : (
        <ul className="space-y-5">
          {reviews.map((r) => (
            <li key={r.id} className="border border-foreground/10 p-4 bg-white">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div>
                  <span className="font-bold text-sm">{r.userName}</span>
                  <span className="ml-3 text-accent tracking-widest">
                    {"★".repeat(r.rating)}
                    {"☆".repeat(5 - r.rating)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-[10px] font-mono text-muted-foreground">
                    {new Date(r.createdAt).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                  {user && user.id === r.userId && (
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="text-[10px] uppercase font-bold text-muted-foreground hover:text-red-600"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
              {r.body && <p className="text-sm text-muted-foreground">{r.body}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-4 py-3">
      <dt className="uppercase text-muted-foreground mb-1">{label}</dt>
      <dd className="font-bold">{value}</dd>
    </div>
  );
}

function ListingMap({ listing }: { listing: Listing }) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [unavailable, setUnavailable] = useState(false);
  const latitude = listing.latitude ?? listing.coordinates?.lat;
  const longitude = listing.longitude ?? listing.coordinates?.lng;

  useEffect(() => {
    if (!mapRef.current || typeof window === "undefined") return;
    let destroyed = false;
    let map: import("leaflet").Map | undefined;
    setUnavailable(false);

    // Determine centre: use lat/lng if available, otherwise geocode via Nominatim
    const initMap = async () => {
      const L = (await import("leaflet")).default;
      if (destroyed || !mapRef.current) return;

      // @ts-expect-error bundler icon fix
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "/leaflet/images/marker-icon-2x.png",
        iconUrl: "/leaflet/images/marker-icon.png",
        shadowUrl: "/leaflet/images/marker-shadow.png",
      });

      let lat = latitude;
      let lng = longitude;

      // If no coordinates, try geocoding via Nominatim
      if (lat == null || lng == null) {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(listing.address)}&format=json&limit=1`,
            { headers: { "Accept-Language": "en" }, signal: AbortSignal.timeout(8000) },
          );
          if (res.ok) {
            const [match] = (await res.json()) as { lat: string; lon: string }[];
            if (match) {
              lat = Number.parseFloat(match.lat);
              lng = Number.parseFloat(match.lon);
            }
          }
        } catch {
          /* ignore */
        }
      }

      if (destroyed || !mapRef.current) return;
      if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        setUnavailable(true);
        return;
      }

      map = L.map(mapRef.current, { zoomControl: true, scrollWheelZoom: false });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      map.setView([lat, lng], 16);
      setTimeout(() => {
        if (!destroyed) map?.invalidateSize();
      }, 250);
      L.marker([lat, lng])
        .addTo(map)
        .bindPopup(`<strong>${escapeAttr(listing.name)}</strong><br>${escapeAttr(listing.address)}`)
        .openPopup();
    };

    void initMap().catch(() => {
      if (destroyed) return;
      map?.remove();
      map = undefined;
      setUnavailable(true);
    });

    return () => {
      destroyed = true;
      map?.remove();
    };
  }, [latitude, longitude, listing.address, listing.name]);

  return (
    <>
      <div ref={mapRef} className={unavailable ? "hidden" : "h-[260px] w-full"} />
      {unavailable && (
        <p role="status" className="px-4 py-3 text-sm text-muted-foreground">
          Map preview unavailable. Use Open in Maps for directions.
        </p>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-2 border-foreground p-3">
      <div className="text-[10px] font-mono uppercase text-muted-foreground mb-1">{label}</div>
      <div className="font-bold">{value}</div>
    </div>
  );
}
