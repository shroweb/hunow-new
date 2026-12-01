import { Link } from "@tanstack/react-router";
import { img, getCategoryFallback } from "@/data/seed";
import { formatShortDate, formatWeekday } from "@/lib/dates";
import type { Article, EventItem, Listing, Offer } from "@/types";
import { useIsSaved, toggleSaved } from "@/lib/bookmarks";
import { articlePath } from "@/lib/taxonomy";
import { openStatus } from "@/lib/hours";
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

export function EventCard({ event }: { event: EventItem }) {
  const saved = useIsSaved("event", event.id);
  const fallback = getCategoryFallback(event.category, event.title);
  const fixtureMatchup = getFixtureMatchup(event);
  return (
    <Link to="/events/$slug" params={{ slug: event.slug }} className="group block">
      <div className="w-full on-dark aspect-[3/2] bg-[#0B1424] mb-5 overflow-hidden relative">
        {fixtureMatchup ? (
          <FixtureArtwork event={event} />
        ) : (
          <img
            src={img(event.featuredImage, 800, 500, fallback)}
            alt={`${event.title} at ${event.locationName}`}
            width={800}
            height={500}
            loading="lazy"
            decoding="async"
            onError={(e) => {
              if (e.currentTarget.src !== fallback) {
                e.currentTarget.onerror = null;
                e.currentTarget.src = fallback;
              }
            }}
            className="relative z-10 w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-700"
          />
        )}
        <div
          className="absolute top-0 left-0 z-20 w-16 bg-accent text-center leading-none pt-2.5 pb-2"
          suppressHydrationWarning
        >
          <div className="text-[13px] font-semibold capitalize">
            {formatWeekday(event.startDate).toLowerCase()}
          </div>
          <div className="font-display text-[2.6rem] leading-[0.95]">
            {Number(event.startDate.slice(8, 10))}
          </div>
          <div className="text-[13px] font-semibold">
            {new Date(`${event.startDate}T12:00:00`).toLocaleDateString("en-GB", {
              month: "short",
            })}
          </div>
        </div>
        {event.isSponsored && (
          <span className="absolute bottom-3 left-3 z-20 bg-accent text-background text-[9px] font-bold uppercase px-2 py-0.5">
            Sponsored
          </span>
        )}
        <HeartButton
          saved={saved}
          label={saved ? `Remove ${event.title} from saved` : `Save ${event.title}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSaved({ kind: "event", id: event.id, slug: event.slug, title: event.title });
          }}
        />
      </div>
      <h3 className="text-xl md:text-[1.4rem] font-bold leading-[1.15] mb-2">
        <span className="hl">{decodeHtml(event.title)}</span>
      </h3>
      <p className="text-[15px] text-muted-foreground">
        {decodeHtml(event.locationName)}
        {event.startTime ? `, ${event.startTime}` : ""}
      </p>
      <p className="text-[15px] text-muted-foreground">{event.category}</p>
    </Link>
  );
}

export function ArticleCard({ article }: { article: Article }) {
  const saved = useIsSaved("story", article.id);
  const fallback = getCategoryFallback(article.category, article.title);
  return (
    <a href={articlePath(article)} className="group block">
      <div className="w-full aspect-[4/3] bg-muted overflow-hidden relative mb-5">
        <img
          src={img(article.featuredImage, 800, 800, fallback)}
          alt={`${article.title} — illustration`}
          width={800}
          height={800}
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
        <HeartButton
          saved={saved}
          label={saved ? `Remove ${article.title} from saved` : `Save ${article.title}`}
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
      <div className="kicker">
        {article.category}
        {article.series && (
          <span className="font-normal text-muted-foreground">
            {article.series}
            {article.seriesOrder ? `, part ${article.seriesOrder}` : ""}
          </span>
        )}
      </div>
      <h3 className="mt-3 text-2xl md:text-[1.75rem] font-bold leading-[1.12]">
        <span className="hl">{article.title}</span>
      </h3>
      <p className="mt-3 text-base text-muted-foreground leading-relaxed line-clamp-2">
        {article.excerpt}
      </p>
      <div className="mt-3 text-sm text-muted-foreground">
        {article.author}, {article.readingMinutes} min read
      </div>
    </a>
  );
}

export function ListingCard({ listing }: { listing: Listing }) {
  const saved = useIsSaved("place", listing.id);
  const status = listing.hours ? openStatus(listing.hours) : null;
  const fallback = getCategoryFallback(listing.category, listing.name);
  return (
    <Link to="/places/$slug" params={{ slug: listing.slug }} className="group block">
      <div className="w-full aspect-[4/3] bg-muted mb-4 overflow-hidden relative">
        <img
          src={img(listing.featuredImage, 600, 450, fallback)}
          alt={`${listing.name} — ${listing.category} in ${listing.area}`}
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
        {listing.isHiddenGem && (
          <span className="absolute top-0 left-0 bg-accent text-sm font-semibold px-3 py-1.5">
            Hidden Gem
          </span>
        )}
        {listing.activeOfferId && (
          <span className="absolute bottom-0 left-0 bg-accent text-sm font-semibold px-3 py-1.5">
            Offer
          </span>
        )}
        <HeartButton
          saved={saved}
          label={saved ? `Remove ${listing.name} from saved` : `Save ${listing.name}`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSaved({ kind: "place", id: listing.id, slug: listing.slug, title: listing.name });
          }}
        />
      </div>
      <h3 className="text-xl font-bold leading-[1.15]">
        <span className="hl">{listing.name}</span>
      </h3>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[15px] text-muted-foreground">
        <span>
          {listing.category}, {listing.area}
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
            {status.open ? "Open" : "Closed"}
          </span>
        )}
      </p>
      <p className="mt-2 text-[15px] text-muted-foreground leading-relaxed line-clamp-2">
        {listing.description}
      </p>
    </Link>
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
