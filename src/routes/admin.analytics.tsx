import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AdminHeader, StatCard } from "@/components/admin/AdminLayout";
import { getAdminAnalytics } from "@/lib/analytics.functions";

const RANGES = [
  { label: "Today", value: 1 },
  { label: "7 days", value: 7 },
  { label: "30 days", value: 30 },
  { label: "90 days", value: 90 },
] as const;
type Range = (typeof RANGES)[number]["value"];

export const Route = createFileRoute("/admin/analytics")({
  loader: async () => ({ analytics: await getAdminAnalytics({ data: { days: 30 } }) }),
  component: AdminAnalytics,
});

type Data = Awaited<ReturnType<typeof getAdminAnalytics>>;
const panel = "rounded-xl border border-border bg-white p-5 md:p-6";
const SOURCES: Record<string, string> = {
  google: "Google",
  bing: "Bing",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X (Twitter)",
  duckduckgo: "DuckDuckGo",
};
const fmt = (n: number) => n.toLocaleString("en-GB");

function AdminAnalytics() {
  const { analytics: initial } = Route.useLoaderData();
  const [data, setData] = useState<Data>(initial);
  const [range, setRange] = useState<Range>(30);
  const [loading, setLoading] = useState(false);

  async function apply(days: Range) {
    setRange(days);
    setLoading(true);
    try {
      setData(await getAdminAnalytics({ data: { days } }));
    } finally {
      setLoading(false);
    }
  }

  const since = data.visitorsSince ? new Date(data.visitorsSince) : null;
  const sinceLabel = since?.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const perVisitor = data.visitors ? (data.pageviews / data.visitors).toFixed(1) : "–";

  return (
    <div>
      <AdminHeader
        title="Analytics"
        subtitle="Visits counted by the site itself, without cookies. Search engines, automated browsers and your own visits aren't counted."
        action={
          <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="Period">
            {RANGES.map((r) => (
              <button
                key={r.value}
                type="button"
                aria-pressed={range === r.value}
                disabled={loading}
                onClick={() => apply(r.value)}
                className={`h-8 rounded-md px-3 text-sm font-medium ${range === r.value ? "bg-white shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {r.label}
              </button>
            ))}
          </div>
        }
      />
      <div className={`space-y-6 px-6 pb-12 pt-4 md:px-10 transition-opacity ${loading ? "opacity-50" : ""}`} aria-busy={loading}>
        <section className="grid grid-cols-2 gap-4 xl:grid-cols-5">
          <StatCard label="Visitors" value={fmt(data.visitors)} />
          <StatCard label="Page views" value={fmt(data.pageviews)} />
          <StatCard label="Pages per visitor" value={perVisitor} />
          <StatCard label="Searches" value={fmt(data.searches)} />
          <StatCard label="Newsletter subscribers" value={fmt(data.totals.subscribers)} />
        </section>

        {sinceLabel && (
          <p className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm">
            Visitor counts start on {sinceLabel}. Before then the site couldn't tell visitors apart, and page views
            included search engine crawlers and automated test visits, so earlier figures read high.
          </p>
        )}

        <section className={panel} aria-labelledby="daily">
          <h2 id="daily" className="mb-4 text-lg font-semibold">
            Page views by day
          </h2>
          <DailyChart rows={data.daily} />
        </section>

        <section className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className={panel}>
            <h2 className="mb-3 text-lg font-semibold">Most viewed pages</h2>
            <Table
              headers={["Page", "Views", "Visitors"]}
              rows={data.popularPaths.map((p) => [
                <a key="l" href={p.label} target="_blank" rel="noreferrer" className="break-all underline-offset-4 hover:underline">
                  {p.label}
                </a>,
                fmt(p.count),
                p.visitors ? fmt(p.visitors) : "–",
              ])}
            />
          </div>
          <div className="space-y-6">
            <div className={panel}>
              <h2 className="mb-1 text-lg font-semibold">Where visitors come from</h2>
              <p className="mb-3 text-sm text-muted-foreground">
                Visits that arrived from another website. Typed-in addresses and apps that hide where they came from
                aren't listed.
              </p>
              <Table
                headers={["Source", "Visits"]}
                rows={data.referrers.map((r) => [SOURCES[r.label] ?? r.label, fmt(r.count)])}
                empty="Recorded from today onwards."
              />
            </div>
            <div className={panel}>
              <h2 className="mb-3 text-lg font-semibold">What people search for</h2>
              <Table headers={["Search", "Times"]} rows={data.searchTerms.map((s) => [s.label, fmt(s.count)])} />
            </div>
          </div>
        </section>

        <p className="text-sm text-muted-foreground">
          Google Analytics will show different numbers. It only counts people who accept its cookies, and these counts
          cover everyone. Accounts: {fmt(data.totals.users)}.
        </p>
      </div>
    </div>
  );
}

function DailyChart({ rows }: { rows: Data["daily"] }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No visits recorded yet.</p>;
  const max = Math.max(...rows.map((r) => r.views), 1);
  const label = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div>
      <div className="flex h-48 items-end gap-[2px]" role="img" aria-label={`Page views per day, highest ${fmt(max)}`}>
        {rows.map((r) => (
          <div key={r.day} className="group relative flex h-full flex-1 items-end">
            <div className="w-full rounded-t-sm bg-[#0B1424] group-hover:bg-accent" style={{ height: `${Math.max(2, (r.views / max) * 100)}%` }} />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-[12px] text-background group-hover:block">
              {label(r.day)}: {fmt(r.views)} views{r.visitors ? `, ${fmt(r.visitors)} visitors` : ""}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[13px] text-muted-foreground">
        <span>{label(rows[0].day)}</span>
        <span>{label(rows[rows.length - 1].day)}</span>
      </div>
    </div>
  );
}

function Table({ headers, rows, empty = "Nothing yet." }: { headers: string[]; rows: React.ReactNode[][]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-[13px] text-muted-foreground">
        <tr>
          {headers.map((h, i) => (
            <th key={h} className={`pb-2 font-semibold ${i ? "text-right" : ""}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j} className={`py-2 ${j ? "text-right tabular-nums whitespace-nowrap pl-3" : ""}`}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
