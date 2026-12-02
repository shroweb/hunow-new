import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ExternalLink, MapPin } from "lucide-react";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { EventCard } from "@/components/cards";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { buildSeoMeta, CANONICAL_BASE } from "@/lib/seo-meta";
import { VENUES, findVenue, upcomingAtVenue } from "@/lib/venues";
import type { EventItem } from "@/types";

export const Route = createFileRoute("/venues/$venue")({
  loader: async ({ params }) => {
    const venue = findVenue(params.venue);
    if (!venue) throw notFound();
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
    return { slug: venue.slug, today, events: upcomingAtVenue(store?.events ?? [], venue, today) };
  },
  head: ({ loaderData }) => {
    const venue = loaderData && findVenue(loaderData.slug);
    if (!venue) return {};
    const events = loaderData.events;
    const next = events.slice(0, 3).map((e) => e.title).join(", ");
    const seo = buildSeoMeta({
      title: `What's On at ${venue.name}, Hull`,
      description: events.length
        ? `${events.length} upcoming events at ${venue.name}${next ? `, including ${next}` : ""}. Dates, times and ticket links.`
        : `Upcoming events at ${venue.name} in Hull, with dates, times and ticket links.`,
      path: `/venues/${venue.slug}`,
      robots: events.length ? undefined : "noindex, follow",
    });
    return {
      ...seo,
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: `What's on at ${venue.name}`,
            itemListElement: events.slice(0, 30).map((e, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `${CANONICAL_BASE}/events/${e.slug}`,
              name: e.title,
            })),
          }),
        },
      ],
    };
  },
  component: VenuePage,
  notFoundComponent: () => (
    <PublicLayout>
      <div className="max-w-3xl mx-auto px-4 py-32 text-center">
        <h1 className="font-display text-6xl mb-4">Venue not found</h1>
        <Link to="/venues" className="underline">
          All venues
        </Link>
      </div>
    </PublicLayout>
  ),
});

function monthKey(e: EventItem, today: string) {
  const date = e.startDate < today ? today : e.startDate;
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

function VenuePage() {
  // The server's date, so the page groups the same way when it starts in the browser
  const { slug, events, today } = Route.useLoaderData();
  const venue = findVenue(slug)!;
  const months: [string, EventItem[]][] = [];
  for (const e of events) {
    const key = monthKey(e, today);
    const group = months.find(([k]) => k === key);
    if (group) group[1].push(e);
    else months.push([key, [e]]);
  }

  return (
    <PublicLayout>
      <Breadcrumbs
        items={[
          { label: "Home", to: "/" },
          { label: "Venues", to: "/venues" },
          { label: venue.name },
        ]}
      />
      <section className="max-w-7xl mx-auto px-4 pt-10 pb-8 md:pt-14">
        <div className="kicker mb-3">{venue.kind}</div>
        <h1 className="text-5xl md:text-7xl font-display uppercase leading-none mb-4">
          What's on at {venue.name}
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground max-w-3xl">{venue.intro}</p>
        <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[15px]">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.mapsQuery)}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 underline underline-offset-4"
          >
            <MapPin size={16} aria-hidden="true" /> {venue.address}
          </a>
          <a href={venue.website} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 underline underline-offset-4">
            <ExternalLink size={16} aria-hidden="true" /> Venue website
          </a>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 pb-12">
        {events.length === 0 ? (
          <p className="border border-dashed border-border px-6 py-12 text-center text-muted-foreground">
            Nothing listed here yet. Check the{" "}
            <a href={venue.website} target="_blank" rel="noreferrer" className="underline">
              venue's own listings
            </a>
            .
          </p>
        ) : (
          months.map(([month, list]) => (
            <div key={month} className="mb-12">
              <h2 className="mb-6 border-b border-border pb-3 text-2xl font-bold">
                {`${month} (${list.length})`}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {list.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            </div>
          ))
        )}
        <p className="text-sm text-muted-foreground">
          Dates and times come from {venue.name} and can change. Check before you travel.
        </p>
      </section>

      <section className="border-t border-border bg-secondary/40">
        <div className="max-w-7xl mx-auto px-4 py-10 grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-xl font-bold mb-2">Getting there</h2>
            <p className="text-muted-foreground">{venue.gettingThere}</p>
          </div>
          <div>
            <h2 className="text-xl font-bold mb-2">Other venues</h2>
            <ul className="flex flex-wrap gap-2">
              {VENUES.filter((v) => v.slug !== venue.slug).map((v) => (
                <li key={v.slug}>
                  <Link
                    to="/venues/$venue"
                    params={{ venue: v.slug }}
                    className="inline-flex min-h-10 items-center border border-border bg-card px-3 text-sm font-medium hover:border-foreground"
                  >
                    {v.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
