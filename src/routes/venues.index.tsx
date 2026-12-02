import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { buildSeoMeta } from "@/lib/seo-meta";
import { VENUES, upcomingAtVenue } from "@/lib/venues";

export const Route = createFileRoute("/venues/")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
    return {
      venues: VENUES.map((venue) => {
        const events = upcomingAtVenue(store?.events ?? [], venue, today);
        return { slug: venue.slug, name: venue.name, kind: venue.kind, intro: venue.intro, count: events.length, next: events[0]?.title };
      }),
    };
  },
  head: () =>
    buildSeoMeta({
      title: "Hull Venues: What's On at Each One",
      description:
        "Upcoming shows, gigs and matches at Connexin Live, Hull City Hall, Hull New Theatre, the MKM Stadium and Craven Park, with dates from the venues.",
      path: "/venues",
    }),
  component: VenuesIndex,
});

function VenuesIndex() {
  const { venues } = Route.useLoaderData();
  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 pt-12 pb-6 md:pt-16">
        <div className="kicker mb-3">What's On</div>
        <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-4">Hull venues</h1>
        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl">
          What's coming up at Hull's biggest stages and grounds, with dates and times from each venue.
        </p>
      </section>
      <section className="max-w-7xl mx-auto px-4 pb-16">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((v) => (
            <li key={v.slug}>
              <Link
                to="/venues/$venue"
                params={{ venue: v.slug }}
                className="group flex h-full flex-col border border-border bg-card p-6 hover:border-foreground transition-colors"
              >
                <span className="text-sm text-muted-foreground">{v.kind}</span>
                <h2 className="mt-1 text-2xl font-bold">
                  <span className="hl">{v.name}</span>
                </h2>
                <p className="mt-2 text-muted-foreground">{v.intro}</p>
                <p className="mt-auto pt-5 text-sm font-semibold">
                  {v.count ? `${v.count} coming up${v.next ? ` · next: ${v.next}` : ""}` : "Nothing listed yet"}
                </p>
                <span className="link-arrow mt-3 text-sm">
                  See what's on <ArrowRight size={15} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </PublicLayout>
  );
}
