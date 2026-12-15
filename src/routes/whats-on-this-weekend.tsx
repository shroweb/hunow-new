import { createFileRoute, Link } from "@tanstack/react-router";
import { EventCard } from "@/components/cards";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { buildSeoMeta } from "@/lib/seo-meta";
import { VENUES, isOn, weekendDates } from "@/lib/venues";
import type { EventItem } from "@/types";

const DAYS = [
  ["friday", "Friday"],
  ["saturday", "Saturday"],
  ["sunday", "Sunday"],
] as const;

const label = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });

function rangeLabel(friday: string, sunday: string) {
  const sameMonth = friday.slice(5, 7) === sunday.slice(5, 7);
  return sameMonth
    ? `${label(friday, { day: "numeric" })}–${label(sunday, { day: "numeric", month: "long" })}`
    : `${label(friday, { day: "numeric", month: "short" })}–${label(sunday, { day: "numeric", month: "short" })}`;
}

export const Route = createFileRoute("/whats-on-this-weekend")({
  loader: async () => {
    const { getStoreFromDatabase } = await import("@/lib/store.functions");
    const store = await getStoreFromDatabase().catch(() => null);
    const weekend = weekendDates();
    const events = (store?.events ?? []).filter(
      (e) => e.status === "published" && !e.isAway && DAYS.some(([key]) => isOn(e, weekend[key])),
    );
    return { weekend, events };
  },
  head: ({ loaderData }) => {
    const w = loaderData?.weekend ?? weekendDates();
    const count = loaderData?.events.length ?? 0;
    const w0 = loaderData?.weekend;
    const fresh = (loaderData?.events ?? []).filter((e) => !(e.endDate && w0 && e.startDate < w0.friday));
    const names = fresh.slice(0, 3).map((e) => e.title).join(", ");
    return buildSeoMeta({
      title: `What's On in Hull This Weekend, ${rangeLabel(w.friday, w.sunday)}`,
      description: count
        ? `${count} things to do in Hull this weekend (${rangeLabel(w.friday, w.sunday)}), including ${names}. Times and ticket links.`
        : `Things to do in Hull this weekend, ${rangeLabel(w.friday, w.sunday)}.`,
      path: "/whats-on-this-weekend",
    });
  },
  component: Weekend,
});

/** Shows that run all week sit in their own list so each day shows what is new that day. */
function split(events: EventItem[], day: string, weekendStart: string) {
  const runs = (e: EventItem) => Boolean(e.endDate) && e.startDate < weekendStart;
  return events
    .filter((e) => isOn(e, day) && !runs(e))
    .sort((a, b) => (a.startTime || "99").localeCompare(b.startTime || "99"));
}

function Weekend() {
  const { weekend, events } = Route.useLoaderData();
  const running = events.filter((e) => Boolean(e.endDate) && e.startDate < weekend.friday);

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 pt-12 pb-6 md:pt-16">
        <div className="kicker mb-3">{rangeLabel(weekend.friday, weekend.sunday)}</div>
        <h1 className="text-6xl md:text-8xl font-display uppercase leading-none mb-4">
          What's On in Hull This Weekend
        </h1>
        <p className="text-lg md:text-xl text-muted-foreground max-w-2xl">
          {events.length
            ? `${events.length} things on from Friday to Sunday: gigs, shows, sport, markets and family days out.`
            : "We don't have anything listed for this weekend yet."}{" "}
          <Link to="/whats-on" className="underline underline-offset-4">
            Full calendar
          </Link>
        </p>
        <nav aria-label="Jump to a day" className="mt-6 flex flex-wrap gap-2">
          {DAYS.map(([key, name]) => (
            <a key={key} href={`#${key}`} className="inline-flex min-h-10 items-center border border-border bg-card px-4 text-sm font-semibold hover:border-foreground">
              {name} {label(weekend[key], { day: "numeric" })}
            </a>
          ))}
        </nav>
      </section>

      {DAYS.map(([key, name]) => {
        const list = split(events, weekend[key], weekend.friday);
        return (
          <section key={key} id={key} className="max-w-7xl mx-auto px-4 py-8 scroll-mt-24">
            <h2 className="mb-6 border-b border-border pb-3 text-3xl font-bold">
              {name} {label(weekend[key], { day: "numeric", month: "long" })}
            </h2>
            {list.length ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {list.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground">Nothing new listed for {name}.</p>
            )}
          </section>
        );
      })}

      {running.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-8">
          <h2 className="mb-6 border-b border-border pb-3 text-3xl font-bold">Running all weekend</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
            {running.map((e) => (
              <EventCard key={e.id} event={e} />
            ))}
          </div>
        </section>
      )}

      <section className="max-w-7xl mx-auto px-4 py-10">
        <h2 className="text-xl font-bold mb-3">By venue</h2>
        <ul className="flex flex-wrap gap-2">
          {VENUES.map((v) => (
            <li key={v.slug}>
              <Link to="/venues/$venue" params={{ venue: v.slug }} className="inline-flex min-h-10 items-center border border-border bg-card px-3 text-sm font-medium hover:border-foreground">
                {v.name}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-6 text-sm text-muted-foreground">
          Times come from each venue or organiser and can change. Check before you travel.
        </p>
      </section>
    </PublicLayout>
  );
}
