import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { AdminHeader } from "@/components/admin/AdminLayout";
import { contentChecks, type ContentCheck } from "@/lib/content-health";
import { useStore } from "@/lib/store";

export const Route = createFileRoute("/admin/content-health")({ component: ContentHealth });

const panel = "rounded-xl border border-border bg-white p-5 md:p-6";
const SHOW = 25;
const GROUPS = ["Posts", "Events", "Places"] as const;

function ContentHealth() {
  const articles = useStore((s) => s.articles);
  const events = useStore((s) => s.events);
  const listings = useStore((s) => s.listings);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const checks = useMemo(() => contentChecks(articles, events, listings, today), [articles, events, listings, today]);
  const [seoOnly, setSeoOnly] = useState(false);
  const visibleChecks = seoOnly ? checks.filter((check) => check.seo) : checks;
  const open = visibleChecks.filter((c) => c.items.length > 0);
  const total = open.reduce((n, c) => n + c.items.length, 0);

  return (
    <div>
      <AdminHeader
        title="To fix"
        subtitle="Review publishing, content and SEO checks. Each result opens the relevant editor."
      />
      <div className="space-y-6 px-6 pb-12 pt-4 md:px-10">
        <label className="flex w-fit items-center gap-2 text-sm">
          <input type="checkbox" checked={seoOnly} onChange={(event) => setSeoOnly(event.target.checked)} />
          SEO checks only
        </label>
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {GROUPS.map((group) => {
            const n = open.filter((c) => c.group === group).reduce((sum, c) => sum + c.items.length, 0);
            return (
              <a key={group} href={`#${group.toLowerCase()}`} className={`${panel} block hover:bg-foreground/[0.02]`}>
                <div className="text-sm text-muted-foreground">{group}</div>
                <div className="mt-1 text-3xl font-semibold tabular-nums">{n}</div>
                <div className="text-sm text-muted-foreground">{n === 1 ? "thing to fix" : "things to fix"}</div>
              </a>
            );
          })}
        </section>

        {total === 0 && (
          <section className={`${panel} flex items-center gap-3`}>
            <CheckCircle2 className="text-green-600" aria-hidden="true" />
            <p>No items to review for these checks.</p>
          </section>
        )}

        {GROUPS.map((group) => {
          const list = visibleChecks.filter((c) => c.group === group);
          return (
            <section key={group} id={group.toLowerCase()} className={panel} aria-labelledby={`h-${group}`}>
              <h2 id={`h-${group}`} className="mb-3 text-lg font-semibold">
                {group}
              </h2>
              <ul className="divide-y divide-border">
                {list.map((check) => (
                  <CheckRow key={check.id} check={check} />
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function CheckRow({ check }: { check: ContentCheck }) {
  const [all, setAll] = useState(false);
  const n = check.items.length;
  if (n === 0) {
    return (
      <li id={check.id} className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
        <CheckCircle2 size={16} className="shrink-0 text-green-600" aria-hidden="true" />
        {check.label}: none
      </li>
    );
  }
  const shown = all ? check.items : check.items.slice(0, SHOW);
  return (
    <li id={check.id} className="py-1">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-start justify-between gap-4 rounded-lg px-2 py-2.5 hover:bg-foreground/[0.03] -mx-2">
          <span className="min-w-0">
            <span className="block font-medium">{check.label}</span>
            <span className="block text-sm text-muted-foreground">{check.why}</span>
          </span>
          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-amber-900">
            {n}
          </span>
        </summary>
        <ul className="mb-2 mt-1 divide-y divide-border rounded-lg border border-border">
          {shown.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate">{item.title}</span>
                {item.meta && <span className="block truncate text-sm text-muted-foreground">{item.meta}</span>}
              </span>
              <Link
                to={check.editTo}
                search={{ edit: item.id, seo: check.seo ? "1" : undefined }}
                className="shrink-0 text-sm font-medium underline underline-offset-4"
              >
                {check.seo ? "Edit SEO" : "Edit"}
              </Link>
            </li>
          ))}
        </ul>
        {n > SHOW && !all && (
          <button type="button" onClick={() => setAll(true)} className="mb-2 text-sm underline underline-offset-4">
            Show all {n}
          </button>
        )}
      </details>
    </li>
  );
}
