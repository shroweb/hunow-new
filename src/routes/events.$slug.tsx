import { socialImageMeta, DEFAULT_OG_IMAGE } from "@/lib/seo-meta";
import { venueForEvent } from "@/lib/venues";
import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { EventCard, EventImageFallback, ListingCard } from "@/components/cards";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { SaveButton } from "@/components/SaveButton";
import { ShareMenu } from "@/components/ShareMenu";
import { downloadICS, googleCalUrl } from "@/lib/ics";
import { fetchEventBySlug } from "@/lib/content-read.functions";
import { getEventRsvp, toggleRsvp } from "@/lib/rsvp.functions";
import { addToHistory } from "@/lib/reading-history";
import { autoLink } from "@/lib/autolink";
import { sanitizeHtml, escapeAttr, decodeHtml } from "@/lib/sanitize";
import { img } from "@/data/seed";
import { getFixtureMatchup } from "@/lib/fixture-artwork";
import { FixtureArtwork } from "@/components/fixtures/FixtureArtwork";
import { getEventVisitorGuide } from "@/lib/event-enrichment";
import { clampDescription, formatTitle } from "@/lib/seo-meta";
import { isSportsFixture } from "@/lib/fixture-pages";

export const Route = createFileRoute("/events/$slug")({
  component: EventDetail,
  loader: async ({ params }) => {
    const event = await fetchEventBySlug({ data: { slug: params.slug } });
    if (!event) {
      // Dates are part of event addresses, so a corrected date leaves an old address behind
      const { resolveRedirect } = await import("@/lib/redirects.functions");
      const match = await resolveRedirect({ data: { path: `/events/${params.slug}` } }).catch(() => null);
      if (match) throw redirect({ href: match.to_path, statusCode: match.permanent ? 301 : 302 });
      throw notFound();
    }
    const { fetchRelatedForEvent } = await import("@/lib/content-read.functions");
    const related = await fetchRelatedForEvent({
      data: {
        eventId: event.id,
        category: event.category,
        locationName: event.locationName,
        address: event.address || "",
      },
    }).catch(() => ({ events: [], listings: [] }));
    return { event, related };
  },
  head: ({ loaderData, params }) => {
    const e = loaderData?.event;
    if (!e) return {};
    const day = (options: Intl.DateTimeFormatOptions) =>
      new Date(`${e.startDate}T12:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
    const plainTitle = decodeHtml(e.title);
    const dated = [
      `${plainTitle}, ${day({ day: "numeric", month: "short", year: "numeric" })}`,
      `${plainTitle}, ${day({ day: "numeric", month: "short" })}`,
      `${plainTitle.slice(0, 48).trim()}…, ${day({ day: "numeric", month: "short" })}`,
    ];
    const title = formatTitle(decodeHtml(e.seo?.title ?? dated.find((t) => t.length <= 60) ?? dated[2]));
    // Weekly events share their copy, so the date goes first
    const summary = e.importVersion
      ? e.description
      : `${plainTitle}, ${day({ weekday: "long", day: "numeric", month: "long" })}. ${e.description}`;
    const description = clampDescription(decodeHtml(e.seo?.description ?? summary), plainTitle);
    const image = e.seo?.ogImage ?? img(e.featuredImage, 1200, 630);
    const url = `/events/${params.slug}`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...(e.seo?.noIndex
          ? [{ name: "robots", content: "noindex,nofollow" }]
          : isSportsFixture(e)
            ? [{ name: "robots", content: "noindex,follow" }]
            : []),
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "event" },
        { property: "og:url", content: `https://www.hunow.co.uk${url}` },
        ...socialImageMeta(image),
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },

      ],
      links: [
        { rel: "canonical", href: e.seo?.canonicalUrl ?? `https://www.hunow.co.uk${url}` },
        { rel: "stylesheet", href: "/leaflet/leaflet.css" },
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify(
            (() => {
              const isSport =
                e.category === "Sport" || e.title.includes(" vs ") || e.title.includes(" Vs ");
              let homeTeam: string | undefined;
              let awayTeam: string | undefined;
              if (isSport && e.title.includes(" vs ")) {
                const parts = e.title.split(" vs ");
                homeTeam = parts[0]?.trim();
                awayTeam = parts[1]?.replace(/\(Away\)/i, "").trim();
              }

              let sportType = "Sport";
              const lowerTitle = e.title.toLowerCase();
              if (
                lowerTitle.includes("hull city") ||
                lowerTitle.includes("football") ||
                lowerTitle.includes(" fc")
              )
                sportType = "Football";
              if (
                lowerTitle.includes("hull kr") ||
                lowerTitle.includes("hull fc") ||
                lowerTitle.includes("super league") ||
                lowerTitle.includes("rugby")
              )
                sportType = "Rugby League";
              if (
                lowerTitle.includes("seahawks") ||
                lowerTitle.includes("jets") ||
                lowerTitle.includes("hockey")
              )
                sportType = "Ice Hockey";
              if (
                lowerTitle.includes("parkrun") ||
                lowerTitle.includes("10k") ||
                lowerTitle.includes("marathon")
              )
                sportType = "Running";

              const numPriceMatch = e.price
                ? e.price.replace(/,/g, "").match(/(\d+(\.\d+)?)/)
                : null;
              const parsedPrice = numPriceMatch ? numPriceMatch[1] : null;

              return {
                "@context": "https://schema.org",
                "@type": isSport ? "SportsEvent" : "Event",
                name: e.title,
                description: e.description,
                startDate: e.startTime ? `${e.startDate}T${e.startTime}` : e.startDate,
                // Google wants an end date: one-day events end the same day
                endDate: e.endDate ?? (e.endTime ? `${e.startDate}T${e.endTime}` : e.startDate),
                eventStatus: "https://schema.org/EventScheduled",
                eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
                image: image ?? DEFAULT_OG_IMAGE,
                url: `https://www.hunow.co.uk${url}`,
                // Sport: the two teams; otherwise the act named in the listing title
                performer: isSport && homeTeam && awayTeam
                  ? [
                      { "@type": "SportsTeam", name: homeTeam },
                      { "@type": "SportsTeam", name: awayTeam },
                    ]
                  : { "@type": "PerformingGroup", name: e.title },
                ...(isSport
                  ? {
                      sport: sportType,
                      ...(homeTeam && awayTeam
                        ? {
                            homeTeam: { "@type": "SportsTeam", name: homeTeam },
                            awayTeam: { "@type": "SportsTeam", name: awayTeam },
                            competitor: [
                              { "@type": "SportsTeam", name: homeTeam },
                              { "@type": "SportsTeam", name: awayTeam },
                            ],
                          }
                        : {}),
                    }
                  : {}),
                location: {
                  "@type": "Place",
                  name: e.locationName,
                  ...(e.isAway
                    ? {}
                    : {
                  address: {
                    "@type": "PostalAddress",
                    streetAddress: e.address || "Kingston upon Hull",
                    addressLocality: "Hull",
                    addressRegion: "East Yorkshire",
                    addressCountry: "GB",
                  },
                      }),
                  ...(e.coordinates
                    ? {
                        geo: {
                          "@type": "GeoCoordinates",
                          latitude: e.coordinates.lat,
                          longitude: e.coordinates.lng,
                        },
                      }
                    : {}),
                },
                isAccessibleForFree: !!e.isFree,
                offers: e.isFree
                  ? {
                      "@type": "Offer",
                      price: "0",
                      priceCurrency: "GBP",
                      availability: "https://schema.org/InStock",
                      url: `https://www.hunow.co.uk${url}`,
                    }
                  : {
                      "@type": "Offer",
                      ...(parsedPrice
                        ? { price: parsedPrice, priceCurrency: "GBP" }
                        : { description: e.price || "See official ticketing" }),
                      url: e.ticketUrl || `https://www.hunow.co.uk${url}`,
                      availability: "https://schema.org/InStock",
                    },
                organizer: {
                  "@type": "Organization",
                  name: e.locationName || "Event Organiser",
                  url: siteOf(e.ticketUrl) ?? `https://www.hunow.co.uk${url}`,
                },
                publisher: {
                  "@type": "Organization",
                  name: "HU NOW",
                  url: "https://www.hunow.co.uk",
                  logo: {
                    "@type": "ImageObject",
                    url: "https://www.hunow.co.uk/hunow.jpg",
                  },
                },
              };
            })(),
          ),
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
                name: "What's On",
                item: "https://www.hunow.co.uk/whats-on",
              },
              {
                "@type": "ListItem",
                position: 3,
                name: e.title,
                item: `https://www.hunow.co.uk${url}`,
              },
            ],
          }),
        },
        ...(e.slug === "hull-fair-2026"
          ? [
              {
                type: "application/ld+json",
                children: JSON.stringify({
                  "@context": "https://schema.org",
                  "@type": "FAQPage",
                  mainEntity: [
                    {
                      "@type": "Question",
                      name: "What are the dates for Hull Fair 2026?",
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: "Hull Fair 2026 runs from Friday 9 October to Saturday 17 October 2026 at Walton Street Fairground. By royal charter tradition, the fair is closed on Sunday 11 October.",
                      },
                    },
                    {
                      "@type": "Question",
                      name: "Do you need tickets for Hull Fair?",
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: "No. Entry to Hull Fair is 100% free. You do not need an admission ticket or booking to enter the fairground site.",
                      },
                    },
                    {
                      "@type": "Question",
                      name: "How much are rides at Hull Fair?",
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: "Admission is free, but rides and games are priced individually by their operators. Official 2026 ride prices have not been published, so visitors should check the displayed price before joining a queue.",
                      },
                    },
                    {
                      "@type": "Question",
                      name: "Where can you park for Hull Fair?",
                      acceptedAnswer: {
                        "@type": "Answer",
                        text: "Hull City Council lists Hull Fair park-and-ride services from Priory Park (HU4 7DY) and Humber Bridge (HU13 0JG), plus public parking at MKM Stadium. Temporary road and permit-parking restrictions apply on specified nearby streets.",
                      },
                    },
                  ],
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
        <h1 className="font-display text-6xl mb-4">EVENT NOT FOUND</h1>
        <Link to="/whats-on" className="underline">
          Back to What's On
        </Link>
      </div>
    </PublicLayout>
  ),
});

function EventDetail() {
  const { event: loadedEvent, related: loaderRelated } = Route.useLoaderData();
  const event = loadedEvent;
  if (!event) throw notFound();

  useEffect(() => {
    addToHistory({ kind: "event", id: event.id, slug: event.slug, title: event.title });
  }, [event.id]);

  const related = loaderRelated.events;
  const relatedVenues = loaderRelated.listings;
  const venue = relatedVenues[0] ?? undefined;

  const linkedContent = event.content
    ? autoLink(event.content, [
        ...relatedVenues.map((l) => ({ name: l.name, path: `/places/${l.slug}` })),
        ...related.map((e) => ({ name: e.title, path: `/events/${e.slug}` })),
      ])
    : undefined;

  const todayIso = new Date().toISOString().slice(0, 10);
  const isPast = (event.endDate || event.startDate) < todayIso;
  const fixtureMatchup = getFixtureMatchup(event);

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          { label: "What's On", to: "/whats-on" },
          { label: event.category },
          { label: decodeHtml(event.title) },
        ]}
      />
      <article className="min-h-screen">
        <div className="relative h-[32vh] md:h-[52vh] w-full overflow-hidden bg-[#16223A]">
          {fixtureMatchup ? (
            <FixtureArtwork event={event} hero />
          ) : (
            <EventHeroImage event={event} />
          )}
          
        </div>
        <div className="max-w-4xl mx-auto px-4 py-8 md:py-12">
          {isPast && (
            <div className="border-2 border-foreground bg-foreground/[0.04] p-4 md:p-5 mb-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-2.5 h-2.5 rounded-full bg-foreground/40 shrink-0" />
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground font-bold">
                    Past Event
                  </div>
                  <p className="text-sm font-medium mt-0.5">
                    This event took place on{" "}
                    <span className="font-bold">
                      {new Date(`${event.startDate}T12:00:00`).toLocaleDateString("en-GB", {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                    .
                  </p>
                </div>
              </div>
              <Link
                to="/whats-on"
                className="shrink-0 text-xs font-bold uppercase tracking-wider px-4 py-2 border-2 border-foreground hover:bg-foreground hover:text-background transition-colors"
              >
                Browse Upcoming Events →
              </Link>
            </div>
          )}
          {event.isSponsored && (
            <div className="inline-block bg-accent text-background text-[10px] font-bold uppercase px-3 py-1 mb-4">
              Sponsored
            </div>
          )}
          <div className="font-mono text-[10px] uppercase text-accent mb-4">{event.category}</div>
          <h1 className="text-5xl md:text-7xl font-display uppercase leading-none mb-8">
            {decodeHtml(event.title)}
          </h1>
          <div className="grid grid-cols-3 gap-4 border-y-2 border-foreground py-5 mb-8 font-mono text-xs uppercase">
            <div>
              <div className="text-muted-foreground mb-1">Date</div>
              <div className="font-bold" suppressHydrationWarning>
                {event.endDate ? (
                  <>
                    {new Date(`${event.startDate}T12:00:00`).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                    })}
                    {" – "}
                    {new Date(`${event.endDate}T12:00:00`).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "long",
                    })}
                  </>
                ) : (
                  new Date(`${event.startDate}T12:00:00`).toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })
                )}
              </div>
            </div>
            <div>
              <div className="text-muted-foreground mb-1">Time</div>
              <div className="font-bold">
                {event.startTime || "See venue"}
                {event.endTime ? ` – ${event.endTime}` : ""}
              </div>
            </div>
            {(event.isFree || event.price) && (
              <div>
                <div className="text-muted-foreground mb-1">Price</div>
                <div className="font-bold">{event.isFree ? "FREE" : event.price}</div>
              </div>
            )}
          </div>
          {/* Primary CTAs */}
          <div className="flex flex-wrap gap-3 mb-6">
            {isPast ? (
              <Link
                to="/whats-on"
                className="inline-flex items-center gap-2 bg-foreground/10 text-foreground px-8 py-4 font-bold uppercase tracking-widest text-sm hover:bg-foreground hover:text-background transition-colors"
              >
                Event Ended — Browse What's On →
              </Link>
            ) : (
              <>
                {event.ticketUrl && (
                  <a
                    href={event.ticketUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block bg-accent text-background px-10 py-4 font-bold uppercase tracking-widest text-sm hover:bg-foreground transition-colors"
                  >
                    Get Tickets →
                  </a>
                )}
                <RsvpButton eventId={event.id} />
              </>
            )}
          </div>

          {!event.content && (
            <div className="space-y-5 text-lg md:text-xl leading-relaxed mb-10 text-foreground/90 font-sans">
              {event.description.split(/\n\n+/).map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>
          )}
          <VisitorGuide event={event} />
          {event.gallery && event.gallery.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-10">
              {event.gallery.map((src: string, i: number) => (
                <div key={i} className="aspect-square overflow-hidden bg-stone-200">
                  <img
                    src={img(src, 600, 600)}
                    alt={`${event.title} — photo ${i + 2}`}
                    width={600}
                    height={600}
                    decoding="async"
                    className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                  />
                </div>
              ))}
            </div>
          )}
          {linkedContent ? (
            <div
              className="mb-8 [&_h2]:font-display [&_h2]:uppercase [&_h2]:text-3xl [&_h2]:mt-10 [&_h2]:mb-4 [&_h2]:leading-none [&_p]:text-lg [&_p]:leading-relaxed [&_p]:mb-4 [&_ul]:text-lg [&_ul]:leading-relaxed [&_ul]:mb-4 [&_ul]:pl-6 [&_ul]:list-disc [&_li]:mb-2 [&_strong]:font-bold"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(linkedContent) }}
            />
          ) : null}
          <div className="border-2 border-foreground mb-8 overflow-hidden">
            <div className="p-5">
              <div className="font-mono text-[10px] uppercase text-muted-foreground mb-1">
                Venue
              </div>
              <div className="font-bold text-lg mb-0.5">
                {venueForEvent(event) ? (
                  <Link
                    to="/venues/$venue"
                    params={{ venue: venueForEvent(event)!.slug }}
                    className="hover:underline"
                  >
                    {event.locationName}
                  </Link>
                ) : venue ? (
                  <Link
                    to="/places/$slug"
                    params={{ slug: venue.slug }}
                    className="hover:underline"
                  >
                    {event.locationName}
                  </Link>
                ) : (
                  event.locationName
                )}
              </div>
              {event.address && <div className="text-sm text-muted-foreground mb-4">{event.address}</div>}
              <div className={event.isAway ? "hidden" : "flex flex-wrap gap-2"}>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${event.locationName}, ${event.address}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-foreground text-background text-[10px] font-bold uppercase tracking-widest hover:bg-accent transition-colors"
                >
                  <svg
                    width="10"
                    height="10"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <polygon points="3 11 22 2 13 21 11 13 3 11" />
                  </svg>
                  Get directions
                </a>
                <a
                  href={`https://maps.apple.com/?q=${encodeURIComponent(`${event.locationName}, ${event.address}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-foreground/30 text-[10px] font-bold uppercase tracking-widest hover:border-foreground transition-colors"
                >
                  Apple Maps
                </a>
              </div>
            </div>
            {!event.isAway && (
            <EventMap
              address={`${event.locationName}, ${event.address}`}
              lat={venue?.latitude ?? event.coordinates?.lat}
              lng={venue?.longitude ?? event.coordinates?.lng}
            />
            )}
          </div>
          {/* Secondary actions */}
          <div className="border-t border-foreground/20 pt-5 flex flex-wrap gap-2">
            <a
              href={googleCalUrl(event)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-foreground/30 text-[10px] font-bold uppercase tracking-widest hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
            >
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              Google Calendar
            </a>
            <button
              onClick={() => downloadICS(event)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-foreground/30 text-[10px] font-bold uppercase tracking-widest hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
            >
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Apple / Outlook
            </button>
            <SaveButton
              kind="event"
              id={event.id}
              slug={event.slug}
              title={event.title}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-foreground/30 text-[10px] font-bold uppercase tracking-widest hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
            />
            <ShareMenu
              title={event.title}
              text={event.description}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-foreground/30 text-[10px] font-bold uppercase tracking-widest hover:border-foreground hover:bg-foreground hover:text-background transition-colors"
            />
          </div>

          <MakeADayOfIt
            event={event}
            listings={relatedVenues.filter(
              (l) => l.name.toLowerCase() !== event.locationName.toLowerCase(),
            )}
          />
        </div>
      </article>

      {!isPast && event.ticketUrl && (
        <div className="md:hidden fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-background/95 px-4 py-2">
          <a href={event.ticketUrl} target="_blank" rel="noreferrer" className="btn-accent flex w-full justify-center">
            Get tickets
          </a>
        </div>
      )}

      {related.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-16 border-t border-border">
          <h2 className="text-4xl font-display uppercase mb-8">Related Events</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {related.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        </section>
      )}

      {(venue || relatedVenues.length > 0) && (
        <section className="max-w-7xl mx-auto px-4 py-16 border-t border-border">
          <h2 className="text-4xl font-display uppercase mb-8">The Venue</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {(venue ? [venue] : relatedVenues).map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </div>
        </section>
      )}
    </PublicLayout>
  );
}

/** A soft, cropped copy fills the width; the venue's artwork sits whole on top of it. */
function EventHeroImage({ event }: { event: import("@/types").EventItem }) {
  const [failed, setFailed] = useState(!event.featuredImage);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth === 0) setFailed(true);
  }, []);
  if (failed) return <EventImageFallback event={event} />;
  const src = img(event.featuredImage, 1600, 900);
  return (
    <>
      <img src={src} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover blur-2xl scale-110 opacity-50" />
      <img
        ref={ref}
        src={src}
        alt={decodeHtml(event.title)}
        fetchPriority="high"
        onError={() => setFailed(true)}
        className="relative w-full h-full object-contain"
      />
    </>
  );
}

function RsvpButton({ eventId }: { eventId: string }) {
  const [going, setGoing] = useState(false);
  const [count, setCount] = useState(0);
  const [hasUser, setHasUser] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getEventRsvp({ data: { eventId } })
      .then((r) => {
        setGoing(r.going);
        setCount(r.count);
        setHasUser(!!r.userId);
      })
      .catch(() => {});
  }, [eventId]);

  const toggle = async () => {
    if (!hasUser) {
      window.location.href = "/sign-in";
      return;
    }
    setLoading(true);
    try {
      const r = await toggleRsvp({ data: { eventId } });
      setGoing(r.going);
      setCount((c) => (r.going ? c + 1 : Math.max(0, c - 1)));
    } catch {
      /* ignore */
    }
    setLoading(false);
  };

  return (
    <button
      onClick={toggle}
      disabled={loading}
      className={`px-5 py-4 border-2 text-xs font-bold uppercase tracking-widest transition-colors disabled:opacity-50 ${going ? "bg-accent text-background border-accent" : "border-foreground hover:bg-foreground hover:text-background"}`}
    >
      {going ? "✓ Going" : "I'm going"}
      {count > 0 && <span className="ml-2 opacity-60">{count}</span>}
    </button>
  );
}

// ── EventMap ───────────────────────────────────────────────────────────────────

function EventMap({
  address,
  lat,
  lng,
}: {
  address: string;
  lat?: number | null;
  lng?: number | null;
}) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [resolved, setResolved] = useState<{ lat: number; lng: number } | null>(
    lat != null && lng != null ? { lat, lng } : null,
  );

  useEffect(() => {
    if (resolved || !address) return;
    // Geocode address via Nominatim
    fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(address)}&format=json&limit=1`,
      { headers: { "Accept-Language": "en" } },
    )
      .then((r) => r.json())
      .then((data: { lat?: string; lon?: string }[]) => {
        if (data[0]?.lat)
          setResolved({ lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon!) });
      })
      .catch(() => {});
  }, [address, resolved]);

  useEffect(() => {
    if (!resolved || !mapRef.current) return;
    let destroyed = false;
    const init = async () => {
      const L = (await import("leaflet")).default;
      if (destroyed || !mapRef.current) return;
      // @ts-expect-error icon fix
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "/leaflet/images/marker-icon-2x.png",
        iconUrl: "/leaflet/images/marker-icon.png",
        shadowUrl: "/leaflet/images/marker-shadow.png",
      });
      const map = L.map(mapRef.current!, { zoomControl: true, scrollWheelZoom: false });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);
      map.setView([resolved.lat, resolved.lng], 16);
      L.marker([resolved.lat, resolved.lng])
        .addTo(map)
        .bindPopup(`<strong>${escapeAttr(address.split(",")[0])}</strong>`)
        .openPopup();
      return map;
    };
    let mapInstance: import("leaflet").Map | undefined;
    void init().then((m) => {
      mapInstance = m;
    });
    return () => {
      destroyed = true;
      mapInstance?.remove();
    };
  }, [resolved, address]);

  if (!resolved) return null;

  return <div ref={mapRef} className="w-full h-48 border-t border-foreground/20" />;
}

function VisitorGuide({ event }: { event: import("@/types").EventItem }) {
  const guide = getEventVisitorGuide(event);
  if (!guide) return null;
  return (
    <section className="border-t border-border pt-6 mb-10">
      <h2 className="text-2xl md:text-3xl font-display mb-4">Getting there</h2>
      <dl className="space-y-3 text-base leading-relaxed">
        <div>
          <dt className="font-semibold">By bus or train</dt>
          <dd className="text-muted-foreground">{guide.transit}</dd>
        </div>
        <div>
          <dt className="font-semibold">Parking</dt>
          <dd className="text-muted-foreground">{guide.parking}</dd>
        </div>
        <div>
          <dt className="font-semibold">Access</dt>
          <dd className="text-muted-foreground">
            Contact {event.locationName} about step-free routes, wheelchair spaces and companion
            tickets before you book.
          </dd>
        </div>
      </dl>
    </section>
  );
}

function MakeADayOfIt({
  event,
  listings,
}: {
  event: import("@/types").EventItem;
  listings: import("@/types").Listing[];
}) {
  if (!listings || listings.length === 0) return null;
  return (
    <div className="border-2 border-foreground p-6 md:p-8 mt-12 mb-8">
      <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-accent mb-2">
        Make a Day of It
      </div>
      <h2 className="text-2xl md:text-3xl font-display uppercase mb-2">
        Eat & Drink Nearby in Hull
      </h2>
      <p className="text-sm text-muted-foreground mb-6 max-w-xl">
        Heading to {event.locationName}? Pair your visit with these top-rated independent local
        spots:
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        {listings.slice(0, 3).map((place) => (
          <Link
            key={place.id}
            to="/places/$slug"
            params={{ slug: place.slug }}
            className="group block border border-foreground/15 p-3.5 hover:border-foreground hover:bg-foreground/5 transition-colors"
          >
            <div className="aspect-[4/3] bg-stone-200 overflow-hidden mb-3">
              <img
                src={img(place.featuredImage, 400, 300)}
                alt={place.name}
                width={400}
                height={300}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </div>
            <div className="text-[9px] font-mono font-bold uppercase text-accent mb-1">
              {place.category} · {place.area}
            </div>
            <div className="font-bold text-base leading-snug group-hover:underline line-clamp-1">
              {place.name}
            </div>
            <p className="text-xs text-muted-foreground line-clamp-2 mt-1.5 leading-relaxed">
              {place.description}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** The home page of a ticket link's site, or undefined if the link isn't a valid web address. */
function siteOf(link?: string) {
  try {
    return link ? new URL(link).origin : undefined;
  } catch {
    return undefined;
  }
}
