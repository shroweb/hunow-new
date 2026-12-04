import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck, Inbox, MessageSquare, Plus, Star } from "lucide-react";
import { AdminHeader, StatCard, adminBtn, adminBtnOutline } from "@/components/admin/AdminLayout";
import { KIND, timeAgo, useAdminNotifications } from "@/components/admin/AdminNotifications";
import { useStore } from "@/lib/store";
import { contentChecks } from "@/lib/content-health";

export const Route = createFileRoute("/admin/")({
  component: Dashboard,
});

const panel = "rounded-xl border border-border bg-white p-5 md:p-6";

function Dashboard() {
  const articles = useStore((s) => s.articles);
  const events = useStore((s) => s.events);
  const listings = useStore((s) => s.listings);
  const newsletter = useStore((s) => s.newsletter);
  const { items, counts } = useAdminNotifications();

  const today = new Date().toISOString().slice(0, 10);
  const upcoming = events
    .filter((e) => e.status === "published" && (e.endDate || e.startDate) >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const published = articles.filter((a) => a.status === "published");
  const drafts = articles.filter((a) => a.status === "draft");
  const recent = [...published].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 5);

  const queue = [
    { label: "Inbox", value: counts.inbox, to: "/admin/submissions", icon: Inbox },
    { label: "Comments", value: counts.comments, to: "/admin/comments", icon: MessageSquare },
    { label: "Reviews", value: counts.reviews, to: "/admin/reviews", icon: Star },
    { label: "Claims", value: counts.claims, to: "/admin/claims", icon: BadgeCheck },
  ] as const;

  const londonToday = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const checks = contentChecks(articles, events, listings, londonToday)
    .filter((check) => check.items.length > 0)
    .sort((a, b) => b.items.length - a.items.length);
  const scheduled = articles
    .filter((a) => a.status === "scheduled" && a.scheduledFor)
    .sort((a, b) => (a.scheduledFor ?? "").localeCompare(b.scheduledFor ?? ""));

  return (
    <div>
      <AdminHeader
        title="Dashboard"
        action={
          <div className="flex flex-wrap gap-2">
            <Link to="/admin/articles" className={adminBtn}>
              <Plus size={16} /> New post
            </Link>
            <Link to="/admin/events" className={adminBtnOutline}>
              <Plus size={16} /> New event
            </Link>
          </div>
        }
      />
      <div className="space-y-6 px-6 pb-10 pt-4 md:px-10">
        <section className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
          <div className={panel}>
            <div className="mb-3 flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold">Waiting for you</h2>
              <Link to="/admin/submissions" className="text-sm underline underline-offset-4">
                Open inbox
              </Link>
            </div>
            {items.length === 0 ? (
              <p className="py-6 text-sm text-muted-foreground">No messages or submissions waiting.</p>
            ) : (
              <ul className="divide-y divide-border">
                {items.slice(0, 5).map((item) => {
                  const Icon = KIND[item.kind].icon;
                  return (
                    <li key={item.id}>
                      <Link
                        to="/admin/submissions"
                        search={{ id: item.id }}
                        className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3 hover:bg-foreground/[0.03]"
                      >
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted">
                          <Icon size={16} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{item.title}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {KIND[item.kind].label} from {item.from}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm text-muted-foreground">{timeAgo(item.createdAt)}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className={`${panel} self-start`}>
            <h2 className="mb-2 text-lg font-semibold">To review</h2>
            <ul>
              {queue.map(({ label, value, to, icon: Icon }) => (
                <li key={to}>
                  <Link
                    to={to}
                    className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-foreground/[0.03]"
                  >
                    <Icon size={17} className="text-muted-foreground" aria-hidden="true" />
                    <span className="flex-1 font-medium">{label}</span>
                    <span className={`tabular-nums ${value ? "font-bold" : "text-muted-foreground"}`}>{value}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-4 xl:grid-cols-4">
          <StatCard label="Published posts" value={published.length} />
          <StatCard label="Upcoming events" value={upcoming.length} />
          <StatCard label="Places" value={listings.length} />
          <StatCard label="Newsletter subscribers" value={newsletter.length} />
        </section>

        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <ListPanel
            title="Next events"
            to="/admin/events"
            rows={upcoming.slice(0, 6).map((e) => ({ id: e.id, label: e.title, meta: shortDate(e.startDate) }))}
            empty="No upcoming events."
          />
          <ListPanel
            title="Latest posts"
            to="/admin/articles"
            rows={recent.map((a) => ({ id: a.id, label: a.title, meta: shortDate(a.publishedAt) }))}
            empty="Nothing published yet."
            footer={drafts.length ? `${drafts.length} draft${drafts.length === 1 ? "" : "s"} not yet published` : undefined}
          />
        </section>

        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <ListPanel
            title="Scheduled to publish"
            to="/admin/articles"
            rows={scheduled.slice(0, 6).map((a) => ({
              id: a.id,
              label: a.title,
              meta: new Date(a.scheduledFor!).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Europe/London",
              }),
            }))}
            empty="Nothing scheduled. Set a post to Scheduled with a date and it goes live by itself."
            footer={scheduled.length ? "Scheduled posts go live at the next daily run, around 9am, after their time." : undefined}
          />
          <div className={panel}>
            <div className="mb-2 flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold">Worth a look</h2>
              <Link to="/admin/content-health" className="text-sm underline underline-offset-4">
                See all
              </Link>
            </div>
            {checks.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">Nothing to fix.</p>
            ) : (
              <ul className="divide-y divide-border">
                {checks.slice(0, 6).map((check) => (
                  <li key={check.id}>
                    <a
                      href={`/admin/content-health#${check.id}`}
                      className="flex items-center justify-between gap-4 py-2.5 hover:underline underline-offset-4"
                    >
                      <span>{check.label}</span>
                      <span className="font-semibold tabular-nums">{check.items.length}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function shortDate(iso: string) {
  return new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

function ListPanel({
  title,
  to,
  rows,
  empty,
  footer,
}: {
  title: string;
  to: string;
  rows: { id: string; label: string; meta: string }[];
  empty: string;
  footer?: string;
}) {
  return (
    <div className={panel}>
      <div className="mb-2 flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold">{title}</h2>
        <Link to={to} className="text-sm underline underline-offset-4">
          Manage
        </Link>
      </div>
      {rows.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.id} className="flex items-baseline justify-between gap-4 py-2.5">
              <span className="truncate">{row.label}</span>
              <span className="shrink-0 text-sm text-muted-foreground">{row.meta}</span>
            </li>
          ))}
        </ul>
      )}
      {footer && <p className="mt-3 text-sm text-muted-foreground">{footer}</p>}
    </div>
  );
}
