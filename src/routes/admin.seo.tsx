import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { AdminHeader } from "@/components/admin/AdminLayout";
import type { PageAudit, SeoIssue } from "@/lib/seo-audit";
import { seoAuditPages, seoCheckLinks, seoPageSpeed, seoSiteCheck } from "@/lib/seo-audit.functions";

export const Route = createFileRoute("/admin/seo")({ component: SeoCheck });

const panel = "rounded-xl border border-border bg-white p-5 md:p-6";
const BATCH = 8;
// Always checked, whatever the sample size
const KEY_PAGES = ["/", "/whats-on", "/things-to-do", "/eat", "/community", "/places", "/stories", "/parks", "/vue-hull-cinema-times"];

type Site = Awaited<ReturnType<typeof seoSiteCheck>>;
type Speed = Awaited<ReturnType<typeof seoPageSpeed>>;
type BrokenLink = { url: string; status: number; location?: string; foundOn: string };

function pick(urls: string[], size: number) {
  const key = KEY_PAGES.map((p) => `https://www.hunow.co.uk${p === "/" ? "" : p}`);
  const rest = urls.filter((u) => !key.includes(u.replace(/\/$/, "")) && !key.includes(u));
  // Stories and guides first: they get most search traffic
  const stories = rest.filter((u) => !/\/(events|places|areas|c)\//.test(u));
  const others = rest.filter((u) => !stories.includes(u));
  return [...key, ...stories, ...others].slice(0, size);
}

function Icon({ level }: { level?: SeoIssue["level"] }) {
  if (level === "error") return <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-label="Error" />;
  if (level === "warning") return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" aria-label="Warning" />;
  return <CheckCircle2 className="h-4 w-4 shrink-0 text-green-600" aria-label="OK" />;
}

function SeoCheck() {
  const [size, setSize] = useState(60);
  const [site, setSite] = useState<Site | null>(null);
  const [pages, setPages] = useState<PageAudit[]>([]);
  const [links, setLinks] = useState<BrokenLink[] | null>(null);
  const [progress, setProgress] = useState("");
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [speed, setSpeed] = useState<Record<string, Speed | "loading">>({});
  const [filter, setFilter] = useState<"issues" | "all">("issues");
  const stop = useRef(false);

  async function run() {
    setRunning(true);
    setError("");
    setPages([]);
    setLinks(null);
    stop.current = false;
    try {
      setProgress("Checking robots.txt and sitemap…");
      const s = await seoSiteCheck();
      setSite(s);
      const urls = pick(s.urls.length ? s.urls : KEY_PAGES.map((p) => `https://www.hunow.co.uk${p}`), size);
      const done: PageAudit[] = [];
      for (let i = 0; i < urls.length && !stop.current; i += BATCH) {
        setProgress(`Checking pages ${i + 1}–${Math.min(i + BATCH, urls.length)} of ${urls.length}…`);
        const batch = await seoAuditPages({ data: { urls: urls.slice(i, i + BATCH) } });
        done.push(...batch);
        setPages([...done]);
      }
      // Each internal link once, remembering a page it appears on
      const foundOn = new Map<string, string>();
      for (const p of done) for (const l of p.internalLinks) if (!foundOn.has(l)) foundOn.set(l, p.url);
      const all = [...foundOn.keys()].filter((u) => !/\/(api|admin|_vercel)\//.test(u));
      const broken: BrokenLink[] = [];
      for (let i = 0; i < all.length && !stop.current; i += 40) {
        setProgress(`Checking internal links ${i + 1}–${Math.min(i + 40, all.length)} of ${all.length}…`);
        const bad = await seoCheckLinks({ data: { urls: all.slice(i, i + 40) } });
        broken.push(...bad.map((b) => ({ ...b, foundOn: foundOn.get(b.url) ?? "" })));
        setLinks([...broken]);
      }
      setLinks(broken);
      setProgress(stop.current ? "Stopped." : `Checked ${done.length} pages and ${all.length} internal links.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  }

  async function testSpeed(url: string) {
    setSpeed((s) => ({ ...s, [url]: "loading" }));
    const result = await seoPageSpeed({ data: { url } }).catch((e) => ({ error: (e as Error).message }));
    setSpeed((s) => ({ ...s, [url]: result as Speed }));
  }

  const summary = useMemo(() => {
    const byCheck = new Map<string, { level: SeoIssue["level"]; count: number }>();
    for (const p of pages)
      for (const i of p.issues) {
        const k = byCheck.get(i.check);
        byCheck.set(i.check, { level: k?.level === "error" || i.level === "error" ? "error" : "warning", count: (k?.count ?? 0) + 1 });
      }
    return [...byCheck.entries()].sort((a, b) => (a[1].level === b[1].level ? b[1].count - a[1].count : a[1].level === "error" ? -1 : 1));
  }, [pages]);

  const errors = pages.reduce((n, p) => n + p.issues.filter((i) => i.level === "error").length, 0);
  const warnings = pages.reduce((n, p) => n + p.issues.filter((i) => i.level === "warning").length, 0);
  const avgMs = pages.length ? Math.round(pages.reduce((n, p) => n + p.ms, 0) / pages.length) : 0;
  const shown = filter === "issues" ? pages.filter((p) => p.issues.length) : pages;

  return (
    <div>
      <AdminHeader
        title="SEO check"
        subtitle="Checks the live site the way Google sees it: robots.txt, sitemap, each page's tags and schema, broken links and mobile speed."
      />
      <div className="space-y-6 px-6 pb-12 pt-4 md:px-10">
        <section className={`${panel} flex flex-wrap items-end gap-4`}>
          <label className="text-sm">
            <span className="mb-1 block text-muted-foreground">Pages to check</span>
            <select className="rounded-md border border-border px-3 py-2" value={size} onChange={(e) => setSize(Number(e.target.value))} disabled={running}>
              {[30, 60, 120, 250, 600].map((n) => (
                <option key={n} value={n}>
                  {n === 600 ? "Whole sitemap" : `${n} pages`}
                </option>
              ))}
            </select>
          </label>
          {running ? (
            <button type="button" className="rounded-md border border-border px-4 py-2 text-sm font-semibold" onClick={() => (stop.current = true)}>
              Stop
            </button>
          ) : (
            <button type="button" className="rounded-md bg-foreground px-4 py-2 text-sm font-semibold text-background" onClick={run}>
              Run live check
            </button>
          )}
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {progress}
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </section>

        {site && (
          <section className="grid grid-cols-2 gap-4 md:grid-cols-5">
            {[
              ["Sitemap URLs", site.sitemapCount],
              ["Pages checked", pages.length],
              ["Errors", errors],
              ["Warnings", warnings],
              ["Avg response", `${avgMs} ms`],
            ].map(([label, value]) => (
              <div key={label} className={panel}>
                <div className="text-sm text-muted-foreground">{label}</div>
                <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
              </div>
            ))}
          </section>
        )}

        {site && (
          <section className={panel}>
            <h2 className="mb-3 text-lg font-semibold">Site-wide</h2>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <Icon level={site.robotsOk ? undefined : "error"} /> robots.txt {site.robotsOk ? "reachable" : "missing"}
              </li>
              <li className="flex items-center gap-2">
                <Icon level={site.sitemapCount ? undefined : "error"} /> Sitemap lists {site.sitemapCount} URLs
              </li>
              {site.problems.map((p) => (
                <li key={p.detail} className="flex items-center gap-2">
                  <Icon level={p.level} /> <strong>{p.check}:</strong> {p.detail}
                </li>
              ))}
              {links && (
                <li className="flex items-center gap-2">
                  <Icon level={links.some((l) => l.status === 404 || l.status === 0) ? "error" : links.length ? "warning" : undefined} />
                  {links.length ? `${links.length} internal links don't go straight to a working page` : "No broken internal links found"}
                </li>
              )}
            </ul>
            {!!links?.length && (
              <table className="mt-4 w-full text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-3">Link</th>
                    <th className="py-1 pr-3">Result</th>
                    <th className="py-1">Found on</th>
                  </tr>
                </thead>
                <tbody>
                  {links.map((l) => (
                    <tr key={l.url} className="border-t border-border align-top">
                      <td className="py-1.5 pr-3 break-all">{l.url.replace("https://www.hunow.co.uk", "")}</td>
                      <td className="py-1.5 pr-3 whitespace-nowrap">
                        {l.status === 0 ? "No response" : l.status}
                        {l.location ? ` → ${l.location.replace("https://www.hunow.co.uk", "")}` : ""}
                      </td>
                      <td className="py-1.5 break-all">
                        <a className="underline" href={l.foundOn} target="_blank" rel="noreferrer">
                          {l.foundOn.replace("https://www.hunow.co.uk", "") || "/"}
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        )}

        {!!summary.length && (
          <section className={panel}>
            <h2 className="mb-3 text-lg font-semibold">Most common problems</h2>
            <ul className="grid gap-2 text-sm sm:grid-cols-2">
              {summary.map(([check, { level, count }]) => (
                <li key={check} className="flex items-center gap-2">
                  <Icon level={level} /> {check}: {count} page{count > 1 ? "s" : ""}
                </li>
              ))}
            </ul>
          </section>
        )}

        {!!pages.length && (
          <section className={panel}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Pages</h2>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={filter === "all"} onChange={(e) => setFilter(e.target.checked ? "all" : "issues")} />
                Show pages with no problems
              </label>
            </div>
            {!shown.length && <p className="text-sm text-muted-foreground">Every checked page passed.</p>}
            <ul className="divide-y divide-border">
              {shown.map((p) => {
                const s = speed[p.url];
                return (
                  <li key={p.url} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <a href={p.url} target="_blank" rel="noreferrer" className="font-medium underline-offset-4 hover:underline break-all">
                        {p.url.replace("https://www.hunow.co.uk", "") || "/"}
                      </a>
                      <span className="flex items-center gap-3 text-muted-foreground">
                        {p.noindex && <span className="rounded bg-muted px-2 py-0.5 text-xs">noindex</span>}
                        <span>{p.ms} ms</span>
                        {s === "loading" ? (
                          <span>Testing mobile speed…</span>
                        ) : s && "error" in s ? (
                          <span className="text-red-600">{s.error}</span>
                        ) : s ? (
                          <span className={s.score >= 90 ? "text-green-700" : s.score >= 50 ? "text-amber-700" : "text-red-600"}>
                            Mobile {s.score} · LCP {s.lcp} · CLS {s.cls}
                            {s.realUsers ? ` · real users: ${s.realUsers.toLowerCase()}` : ""}
                          </span>
                        ) : (
                          <button type="button" className="underline" onClick={() => testSpeed(p.url)}>
                            Test mobile speed
                          </button>
                        )}
                      </span>
                    </div>
                    {p.title && <div className="text-muted-foreground">{p.title}</div>}
                    <ul className="mt-1 space-y-0.5">
                      {p.issues.map((i) => (
                        <li key={i.check + i.detail} className="flex items-start gap-2">
                          <Icon level={i.level} />
                          <span>
                            <strong>{i.check}:</strong> {i.detail}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
