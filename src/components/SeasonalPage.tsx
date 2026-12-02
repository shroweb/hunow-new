import { Link } from "@tanstack/react-router";
import { EventCard } from "@/components/cards";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { buildSeoMeta } from "@/lib/seo-meta";
import { currentWindow, findSeasonalPage, rangeLabel, SEASONAL_PAGES } from "@/lib/seasonal-pages";
import type { EventItem } from "@/types";

export async function loadSeasonalPage(slug: string) {
  const page = findSeasonalPage(slug)!;
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const window = currentWindow(page, today);
  if (!window) return { slug, today, window: null, events: [] as EventItem[] };
  const { getStoreFromDatabase } = await import("@/lib/store.functions");
  const store = await getStoreFromDatabase().catch(() => null);
  const events = (store?.events ?? [])
    .filter(
      (e) =>
        e.status === "published" &&
        !e.isAway &&
        e.startDate <= window.to &&
        (e.endDate || e.startDate) >= window.from &&
        (e.endDate || e.startDate) >= today &&
        page.include(e),
    )
    .sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.startTime || "").localeCompare(b.startTime || ""));
  return { slug, today, window, events };
}

type Data = Awaited<ReturnType<typeof loadSeasonalPage>>;

export function seasonalHead(data: Data | undefined) {
  if (!data) return {};
  const page = findSeasonalPage(data.slug)!;
  const range = data.window ? rangeLabel(data.window.from, data.window.to) : "";
  const from = data.window?.from ?? "";
  return buildSeoMeta({
    title: page.heading(range).trim(),
    description: page.description(range, data.events.filter((e) => e.startDate >= from).length),
    path: `/${page.slug}`,
    // Out of season with no dates, the page has nothing useful to show
    robots: data.window ? undefined : "noindex, follow",
  });
}

export function SeasonalPageView({ data }: { data: Data }) {
  const page = findSeasonalPage(data.slug)!;
  const range = data.window ? rangeLabel(data.window.from, data.window.to) : "";
  // Shows that opened before the dates are listed after the ones that start during them
  const from = data.window?.from ?? "";
  const starting = data.events.filter((e) => e.startDate >= from);
  const running = data.events.filter((e) => e.startDate < from);
  const others = SEASONAL_PAGES.filter((p) => p.slug !== page.slug && currentWindow(p, data.today));

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 pt-12 pb-6 md:pt-16">
        <div className="kicker mb-3">{range || "What's on"}</div>
        <h1 className="text-5xl md:text-7xl font-display uppercase leading-none mb-5">{page.heading(range).trim()}</h1>
        <p className="text-lg md:text-xl text-muted-foreground max-w-3xl">{page.intro}</p>
      </section>

      <section className="max-w-7xl mx-auto px-4 py-8">
        <h2 className="mb-6 border-b border-border pb-3 text-3xl font-bold">
          {starting.length ? `What's on (${starting.length})` : "What's on"}
        </h2>
        {!data.window ? (
          <p className="text-muted-foreground">
            Dates for next year aren't listed yet. See the{" "}
            <Link to="/whats-on" className="underline">
              full calendar
            </Link>
            .
          </p>
        ) : starting.length ? (
          <EventGrid events={starting} />
        ) : (
          <p className="text-muted-foreground">
            Nothing new is listed for these dates yet. Venues add shows all the time, so check back, or see the{" "}
            <Link to="/whats-on" className="underline">
              full calendar
            </Link>
            .
          </p>
        )}
        {running.length > 0 && (
          <>
            <h2 className="mt-14 mb-6 border-b border-border pb-3 text-2xl font-bold">Still running ({running.length})</h2>
            <EventGrid events={running} />
          </>
        )}
        {data.window?.note && <p className="mt-6 text-sm text-muted-foreground">{data.window.note}</p>}
      </section>

      <section className="border-t border-border bg-secondary/40">
        <div className="max-w-7xl mx-auto px-4 py-10 grid gap-10 md:grid-cols-3">
          <div>
            <h2 className="text-xl font-bold mb-3">Good to know</h2>
            <ul className="space-y-2 text-muted-foreground list-disc pl-5">
              {page.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-xl font-bold mb-3">Our guides</h2>
            <ul className="space-y-2">
              {page.guides.map((g) => (
                <li key={g.href}>
                  <a href={g.href} className="underline underline-offset-4">
                    {g.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to="/whats-on-this-weekend" className="underline underline-offset-4">
                  What's on this weekend
                </Link>
              </li>
            </ul>
          </div>
          {others.length > 0 && (
            <div>
              <h2 className="text-xl font-bold mb-3">Coming up</h2>
              <ul className="space-y-2">
                {others.map((p) => (
                  <li key={p.slug}>
                    <a href={`/${p.slug}`} className="underline underline-offset-4">
                      {p.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <p className="max-w-7xl mx-auto px-4 pb-10 text-sm text-muted-foreground">
          Dates and times come from venues and organisers and can change. Check before you travel.
        </p>
      </section>
    </PublicLayout>
  );
}

function EventGrid({ events }: { events: EventItem[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
      {events.map((e) => (
        <EventCard key={e.id} event={e} />
      ))}
    </div>
  );
}
