import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { buildSeoMeta } from "@/lib/seo-meta";

const VUE_BOOKING = "https://www.myvue.com/cinema/hull-princes-quay/whats-on";

export const Route = createFileRoute("/vue-hull-cinema-times")({
  loader: async () => {
    const { fetchCinemaShowtimes } = await import("@/lib/cinema.functions");
    const showtimes = await fetchCinemaShowtimes({ data: { cinema: "vue-hull" } }).catch(() => null);
    return { showtimes };
  },
  head: ({ loaderData }) => {
    const seo = buildSeoMeta({
      title: "Vue Hull Cinema Times: What's On at Princes Quay",
      description:
        "Film times at Vue Hull in Princes Quay Shopping Centre, updated twice a week, with links to book on Vue's website.",
      path: "/vue-hull-cinema-times",
    });
    // Each film once, in the order it first appears
    const films = new Map<string, string | undefined>();
    for (const day of loaderData?.showtimes?.days ?? []) {
      for (const film of day.films) if (!films.has(film.title)) films.set(film.title, film.posterUrl);
    }
    if (!films.size) return seo;
    return {
      ...seo,
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "ItemList",
            name: "Films showing at Vue Hull",
            itemListElement: [...films].map(([title, poster], i) => ({
              "@type": "ListItem",
              position: i + 1,
              item: { "@type": "Movie", name: title, ...(poster ? { image: poster } : {}) },
            })),
          }),
        },
      ],
    };
  },
  component: VueHullPage,
});

function londonToday() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
}

function dayLabel(date: string) {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function VueHullPage() {
  const { showtimes } = Route.useLoaderData();
  // Work out "today" in the browser so cached pages never show past days
  const [today, setToday] = useState("");
  useEffect(() => setToday(londonToday()), []);
  const days = useMemo(
    () => (showtimes?.days ?? []).filter((d) => !today || d.date >= today).sort((a, b) => a.date.localeCompare(b.date)),
    [showtimes, today],
  );
  const [picked, setPicked] = useState<string | null>(null);
  const day = days.find((d) => d.date === picked) ?? days[0];
  const updated = showtimes?.updatedAt
    ? new Date(showtimes.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" })
    : null;

  return (
    <PublicLayout>
      <section className="max-w-7xl mx-auto px-4 py-12 md:py-20 border-b-2 border-foreground">
        <div className="text-[10px] font-mono uppercase mb-4 text-accent">Cinema · Princes Quay</div>
        <h1 className="text-5xl md:text-8xl font-display uppercase leading-none mb-4">Vue Hull Film Times</h1>
        <p className="text-xl max-w-2xl text-muted-foreground">
          What's showing at Vue in Princes Quay Shopping Centre, Hull. Times can change, so check on{" "}
          <a href={VUE_BOOKING} className="underline" target="_blank" rel="noopener">Vue's website</a> when you book.
        </p>
        {updated && <p className="text-xs font-mono uppercase mt-4 text-muted-foreground">Times last updated {updated}</p>}
      </section>

      {!day ? (
        <section className="max-w-7xl mx-auto px-4 py-24 text-center">
          <p className="font-display text-4xl uppercase mb-4">New times coming soon</p>
          <p className="text-muted-foreground mb-6">We update these twice a week. In the meantime, see today's films on Vue's website.</p>
          <a href={VUE_BOOKING} target="_blank" rel="noopener" className="inline-block bg-foreground text-background px-6 py-3 font-bold uppercase text-sm">
            See times at Vue
          </a>
        </section>
      ) : (
        <>
          <section className="max-w-7xl mx-auto px-4 py-5 border-b border-border flex flex-wrap gap-2">
            {days.map((d) => (
              <button
                key={d.date}
                onClick={() => setPicked(d.date)}
                className={`px-3 py-1.5 text-[10px] font-bold uppercase ${d.date === day.date ? "bg-foreground text-background" : "border border-foreground/20 hover:bg-foreground/5"}`}
              >
                {d.date === today ? "Today" : dayLabel(d.date)}
              </button>
            ))}
          </section>
          <section className="max-w-7xl mx-auto px-4 py-8 divide-y divide-border">
            {day.films.map((film) => (
              <div key={film.title} className="py-6 flex flex-row items-start gap-4">
                {film.posterUrl ? (
                  <img
                    src={film.posterUrl}
                    alt={`${film.title} poster`}
                    loading="lazy"
                    width={92}
                    height={138}
                    className="w-20 md:w-24 aspect-[2/3] object-cover shrink-0 bg-muted"
                  />
                ) : (
                  <div className="w-20 md:w-24 aspect-[2/3] shrink-0 bg-muted flex items-center justify-center text-[10px] font-mono uppercase text-muted-foreground text-center p-1">
                    No poster
                  </div>
                )}
                <div className="flex-1 flex flex-col md:flex-row md:items-start gap-4">
                <h2 className="font-display text-2xl uppercase md:w-1/3">{film.title}</h2>
                <div className="flex-1 space-y-2">
                  {film.formats.map((f) => (
                    <div key={f.format} className="flex flex-wrap items-center gap-2">
                      <span className="text-[10px] font-bold uppercase w-20 text-muted-foreground">{f.format}</span>
                      {f.times.map((t) => (
                        <a key={t} href={VUE_BOOKING} target="_blank" rel="noopener" className="border border-foreground/20 px-3 py-1 font-mono text-sm hover:bg-foreground hover:text-background">
                          {t}
                        </a>
                      ))}
                    </div>
                  ))}
                </div>
                </div>
              </div>
            ))}
          </section>
          <section className="max-w-7xl mx-auto px-4 pb-16">
            <a href={VUE_BOOKING} target="_blank" rel="noopener" className="inline-block bg-foreground text-background px-6 py-3 font-bold uppercase text-sm">
              Book at Vue Hull
            </a>
            <p className="text-[10px] text-muted-foreground mt-6">
              Film posters from{" "}
              <a href="https://www.themoviedb.org/" className="underline" target="_blank" rel="noopener">TMDB</a>. This
              product uses the TMDB API but is not endorsed or certified by TMDB.
            </p>
          </section>
        </>
      )}
    </PublicLayout>
  );
}
