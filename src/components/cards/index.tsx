import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { img, getCategoryFallback } from "@/data/seed";
import { eventCardDate, formatShortDate, formatShortMonth, formatWeekday } from "@/lib/dates";
import type { Article, EventItem, Listing, Offer } from "@/types";
import { useIsSaved, toggleSaved } from "@/lib/bookmarks";
import { articlePath } from "@/lib/taxonomy";
import { openStatus, isComingSoon } from "@/lib/hours";
import { decodeHtml } from "@/lib/sanitize";
import { getFixtureMatchup } from "@/lib/fixture-artwork";
import { FixtureArtwork } from "@/components/fixtures/FixtureArtwork";

function HeartButton({
  saved,
  onClick,
  label,
}: {
  saved: boolean;
  onClick: (e: React.MouseEvent) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={label}
      onClick={onClick}
      className={`absolute top-3 right-3 z-20 size-10 grid place-items-center transition-colors ${saved ? "bg-accent" : "bg-white text-[#0B1424] hover:bg-accent"}`}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill={saved ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M6 4h12v17l-6-4.5L6 21z" />
      </svg>
    </button>
  );
}

/** The venue's own picture, or a plain panel. Never a stock photo of some other show. */
function EventImage({ event }: { event: EventItem }) {
  const [failed, setFailed] = useState(!event.featuredImage);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    // The image can fail before React attaches onError
    if (ref.current?.complete && ref.current.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return <EventImageFallback event={event} />;
  return (
    <img
      ref={ref}
      src={img(event.featuredImage, 800, 500)}
      alt={`${decodeHtml(event.title)} at ${decodeHtml(event.locationName)}`}
      width={800}
      height={500}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="relative z-10 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
    />
  );
}

export function EventImageFallback({ event }: { event: EventItem }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-end bg-[#16223A] p-5 text-white" aria-hidden="true">
      <span className="h-1 w-10 bg-accent mb-3" />
      <span className="font-display font-display-keep text-4xl leading-none">{event.category}</span>
      <span className="mt-1 text-sm text-white/75">{decodeHtml(event.locationName)}</span>
    </div>
  );
}

export function EventCard({
  event,
  imageAspect = "aspect-[3/2]",
}: {
  event: EventItem;
  imageAspect?: string;
}) {
  const saved = useIsSaved("event", event.id);
  const fixtureMatchup = getFixtureMatchup(event);
  const shown = eventCardDate(event);
  return (
    <div className="relative h-full">
    <Link to="/events/$slug" params={{ slug: event.slug }} className="group flex flex-col h-full">
      <div className={`w-full on-dark ${imageAspect} bg-[#0B1424] mb-4 overflow-hidden relative`}>
        {fixtureMatchup ? (
          <FixtureArtwork event={event} />
        ) : (
          <EventImage event={event} />
        )}
        <div
          className="absolute top-0 left-0 z-20 w-15 bg-accent text-foreground text-center leading-none pt-2 pb-2"
          suppressHydrationWarning
        >
          <div className="text-[11px] font-semibold uppercase tracking-wide">
            {shown.onNow ? "Until" : formatWeekday(event.startDate)}
          </div>
          <div className="font-display text-[2.3rem] leading-[0.95]">
            {Number(shown.date.slice(8, 10))}
          </div>
          <div className="text-[11px] font-semibold uppercase">
            {formatShortMonth(shown.date)}
          </div>
        </div>
        {event.isSponsored && (
          <span className="absolute bottom-3 left-3 z-20 bg-accent text-foreground text-[10px] font-bold uppercase px-2 py-0.5">
            Sponsored
          </span>
        )}
        {event.isFree && (
          <span className="absolute bottom-3 right-3 z-20 bg-white/95 text-foreground text-[10px] font-mono font-semibold uppercase px-2 py-0.5">
            Free
          </span>
        )}
      </div>
      <div className="font-mono text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5">
        {event.category}
      </div>
      <h3 className="font-editorial text-xl md:text-[1.4rem] font-semibold leading-[1.18] mb-2">
        <span className="hl">{decodeHtml(event.title)}</span>
      </h3>
      <p className="mt-auto text-sm text-muted-foreground">
        {decodeHtml(event.locationName)}
        {event.startTime ? ` · ${event.startTime}` : ""}
      </p>
    </Link>
      <HeartButton
        saved={saved}
        label={saved ? `Remove ${decodeHtml(event.title)} from saved` : `Save ${decodeHtml(event.title)}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleSaved({ kind: "event", id: event.id, slug: event.slug, title: event.title });
        }}
      />
    </div>
  );
}

export function ArticleCard({ article }: { article: Article }) {
  const saved = useIsSaved("story", article.id);
  const fallback = getCategoryFallback(article.category, article.title);
  const cleanTitle = decodeHtml(article.title);
  const cleanExcerpt = decodeHtml(article.excerpt);
  return (
    <div className="relative h-full">
    <a href={articlePath(article)} className="group flex flex-col h-full">
      <div className="w-full aspect-[4/3] bg-muted overflow-hidden relative mb-4">
        <img
          src={img(article.featuredImage, 800, 600, fallback)}
          alt=""
          width={800}
          height={600}
          loading="lazy"
          decoding="async"
          onError={(e) => {
            if (e.currentTarget.src !== fallback) {
              e.currentTarget.onerror = null;
              e.currentTarget.src = fallback;
            }
          }}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
        />
      </div>
      <div className="kicker">
        {article.category}
        {article.series && (
          <span className="font-normal text-muted-foreground">
            {article.series}
            {article.seriesOrder ? `, part ${article.seriesOrder}` : ""}
          </span>
        )}
      </div>
      <h3 className="mt-2.5 font-editorial text-2xl md:text-[1.6rem] font-semibold leading-[1.16]">
        <span className="hl">{cleanTitle}</span>
      </h3>
      <p className="mt-2.5 text-[15px] text-muted-foreground leading-relaxed line-clamp-2">
        {cleanExcerpt}
      </p>
      <div className="mt-auto pt-3 font-mono text-xs text-muted-foreground">
        {article.author} · {article.readingMinutes} min read
      </div>
    </a>
      <HeartButton
        saved={saved}
        label={saved ? `Remove ${cleanTitle} from saved` : `Save ${cleanTitle}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleSaved({
            kind: "story",
            id: article.id,
            slug: article.slug,
            title: article.title,
            subcategory: article.subcategory,
          });
        }}
      />
    </div>
  );
}

/** A plain panel for places we don't have a photo of yet. */
export function PlaceImageFallback({ listing }: { listing: Pick<Listing, "category" | "area"> }) {
  return (
    <div className="absolute inset-0 flex flex-col justify-end bg-[#16223A] p-5 text-white" aria-hidden="true">
      <span className="h-1 w-10 bg-accent mb-3" />
      <span className="font-display font-display-keep text-4xl leading-none">{listing.category}</span>
      <span className="mt-1 text-sm text-white/75">{listing.area}</span>
    </div>
  );
}

export function ListingCard({ listing }: { listing: Listing }) {
  const saved = useIsSaved("place", listing.id);
  const status = isComingSoon(listing)
    ? { open: false, label: "Coming soon" }
    : listing.hours ? openStatus(listing.hours) : null;
  const fallback = getCategoryFallback(listing.category, listing.name);
  const cleanName = decodeHtml(listing.name);
  const cleanDesc = decodeHtml(listing.description);
  return (
    <div className="relative h-full">
    <Link to="/places/$slug" params={{ slug: listing.slug }} className="group flex flex-col h-full">
      <div className="w-full aspect-[4/3] bg-muted mb-4 overflow-hidden relative">
        {listing.featuredImage ? (
          <img
            src={img(listing.featuredImage, 600, 450, fallback)}
            alt={`${cleanName} — ${listing.category} in ${listing.area}`}
            width={600}
            height={450}
            loading="lazy"
            decoding="async"
            onError={(e) => {
              if (e.currentTarget.src !== fallback) {
                e.currentTarget.onerror = null;
                e.currentTarget.src = fallback;
              }
            }}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
          />
        ) : (
          <PlaceImageFallback listing={listing} />
        )}
        {listing.isHiddenGem && (
          <span className="absolute top-0 left-0 bg-accent text-foreground text-xs font-semibold px-3 py-1.5">
            Hidden Gem
          </span>
        )}
        {listing.activeOfferId && (
          <span className="absolute bottom-0 left-0 bg-accent text-foreground text-xs font-semibold px-3 py-1.5">
            Offer
          </span>
        )}
      </div>
      <h3 className="font-editorial text-xl font-semibold leading-[1.18]">
        <span className="hl">{cleanName}</span>
      </h3>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        <span>
          {listing.category} · {listing.area}
        </span>
        {status && (
          <span
            title={status.label}
            className={`inline-flex items-center gap-1.5 ${status.open ? "font-semibold text-foreground" : ""}`}
          >
            <span
              className={`size-2 rounded-full ${status.open ? "bg-emerald-600" : "bg-foreground/30"}`}
              aria-hidden="true"
            />
            {status.label === "Coming soon" ? "Coming soon" : status.open ? "Open" : "Closed"}
          </span>
        )}
      </p>
      <p className="mt-2 text-sm text-muted-foreground leading-relaxed line-clamp-2">
        {cleanDesc}
      </p>
    </Link>
      <HeartButton
        saved={saved}
        label={saved ? `Remove ${cleanName} from saved` : `Save ${cleanName}`}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleSaved({ kind: "place", id: listing.id, slug: listing.slug, title: listing.name });
        }}
      />
    </div>
  );
}

export function OfferCard({ offer }: { offer: Offer }) {
  return (
    <div className="p-4 border border-foreground/10 bg-accent/5 flex items-center gap-4 group">
      <div className="size-16 shrink-0 bg-accent grid place-items-center text-background font-display text-2xl">
        %
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[10px] font-bold uppercase text-accent">{offer.businessName}</div>
        <div className="font-bold truncate">{offer.title}</div>
        <div
          className="text-[11px] font-mono uppercase text-muted-foreground mt-1"
          suppressHydrationWarning
        >
          Ends {formatShortDate(offer.endDate)}
        </div>
      </div>
    </div>
  );
}
