import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  BadgeCheck,
  BarChart2,
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  Download,
  ExternalLink,
  FileText,
  Home,
  Image,
  Inbox,
  Layers,
  LayoutDashboard,
  LogOut,
  Mail,
  Map,
  MapPin,
  Megaphone,
  Menu,
  MessageSquare,
  PenLine,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Star,
  Users,
  X,
  type LucideIcon,
  ClipboardCheck,
  SearchCheck,
} from "lucide-react";
import { getCurrentUser, signOutUser } from "@/lib/auth.functions";
import type { AuthUser } from "@/lib/auth.server";
import {
  AdminNotificationsProvider,
  NotificationBell,
  useAdminNotifications,
} from "@/components/admin/AdminNotifications";

type BadgeKey = "inbox" | "comments" | "claims" | "reviews";
interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: BadgeKey;
}

const TOP_ITEMS: NavItem[] = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { to: "/admin/submissions", label: "Inbox", icon: Inbox, badge: "inbox" },
  { to: "/admin/homepage", label: "Homepage", icon: Home },
  { to: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/admin/content-health", label: "To fix", icon: ClipboardCheck },
  { to: "/admin/seo", label: "SEO check", icon: SearchCheck },
];

const GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: "Content",
    items: [
      { to: "/admin/articles", label: "Posts", icon: FileText },
      { to: "/admin/events", label: "Events", icon: CalendarDays },
      { to: "/admin/listings", label: "Places", icon: MapPin },
      { to: "/admin/areas", label: "Area guides", icon: Map },
      { to: "/admin/editorial-picks", label: "Editor's picks", icon: Sparkles },
      { to: "/admin/media", label: "Media", icon: Image },
      { to: "/admin/authors", label: "Authors", icon: PenLine },
      { to: "/admin/polls", label: "Polls", icon: BarChart2 },
      { to: "/admin/hull-fair-map", label: "Hull Fair map", icon: MapPin },
    ],
  },
  {
    title: "Community",
    items: [
      { to: "/admin/comments", label: "Comments", icon: MessageSquare, badge: "comments" },
      { to: "/admin/reviews", label: "Reviews", icon: Star, badge: "reviews" },
      { to: "/admin/claims", label: "Claims", icon: BadgeCheck, badge: "claims" },
      { to: "/admin/businesses", label: "Businesses", icon: Building2 },
      { to: "/admin/users", label: "Users", icon: Users },
    ],
  },
  {
    title: "Marketing",
    items: [
      { to: "/admin/newsletter", label: "Newsletter", icon: Mail },
      { to: "/admin/subscribers", label: "Subscribers", icon: Users },
      { to: "/admin/ads", label: "Ads", icon: Megaphone },
    ],
  },
  {
    title: "Setup",
    items: [
      { to: "/admin/settings", label: "Settings", icon: Settings },
      { to: "/admin/taxonomy", label: "Categories", icon: Layers },
      { to: "/admin/redirects", label: "Redirects", icon: ArrowLeftRight },
      { to: "/admin/import", label: "Import", icon: Download },
      { to: "/admin/pwa", label: "App", icon: Smartphone },
    ],
  },
];

const OPEN_KEY = "hunow-admin-open-groups";
const isActive = (to: string, pathname: string) =>
  to === "/admin" ? pathname === "/admin" || pathname === "/admin/" : pathname.startsWith(to);

export function AdminLayout() {
  const [user, setUser] = useState<AuthUser | null | undefined>(undefined);

  useEffect(() => {
    getCurrentUser()
      .then(setUser)
      .catch(() => setUser(null));
  }, []);

  if (user === undefined) {
    return (
      <div className="admin min-h-screen bg-background grid place-items-center px-4">
        <p className="text-sm text-muted-foreground" role="status">
          Checking your access…
        </p>
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="admin min-h-screen bg-background grid place-items-center px-4">
        <div className="w-full max-w-sm rounded-xl border border-border bg-white p-7">
          <img src="/hunow-logo.svg" alt="HU NOW" width={940} height={475} className="mb-5 h-12 w-auto" />
          <h1 className="text-2xl font-bold">Admin</h1>
          <p className="mt-1 mb-5 text-sm text-muted-foreground">Sign in with an admin account to continue.</p>
          <div className="flex flex-wrap gap-2">
            <Link to="/sign-in" search={{ redirect: "/admin" }} className={adminBtn}>
              Sign in
            </Link>
            <Link to="/" className={adminBtnOutline}>
              Back to site
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <AdminNotificationsProvider>
      <AdminShell user={user} />
    </AdminNotificationsProvider>
  );
}

function AdminShell({ user }: { user: AuthUser }) {
  // Visits from this device stop counting in Analytics once an administrator signs in here
  useEffect(() => {
    try {
      localStorage.setItem("hunow-staff", "1");
    } catch {
      /* counted as a normal visitor */
    }
  }, []);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { unread } = useAdminNotifications();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [pathname]);

  // The count shows in the browser tab too
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\+?\) /, "");
    document.title = unread ? `(${unread > 9 ? "9+" : unread}) ${base}` : base;
  }, [unread, pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <div className="admin min-h-screen bg-background lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[100] focus:rounded-lg focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:text-background"
      >
        Skip to content
      </a>

      <aside className="sticky top-0 hidden h-screen lg:block">
        <Sidebar user={user} pathname={pathname} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setMenuOpen(false)}
            className="absolute inset-0 bg-[#0B1424]/60"
          />
          <div className="relative h-full w-[min(288px,85vw)]">
            <Sidebar user={user} pathname={pathname} onClose={() => setMenuOpen(false)} />
          </div>
        </div>
      )}

      <div className="min-w-0">
        <div className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-border bg-background/95 px-4 backdrop-blur md:px-10">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            className="-ml-2 grid size-10 place-items-center rounded-lg hover:bg-foreground/5 lg:hidden"
          >
            <Menu size={20} />
          </button>
          <Link to="/admin" className="lg:hidden" aria-label="Admin dashboard">
            <img src="/hunow-logo.svg" alt="HU NOW" width={940} height={475} className="h-8 w-auto" />
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium hover:bg-foreground/5"
            >
              <ExternalLink size={16} />
              <span className="hidden sm:inline">View site</span>
              <span className="sr-only sm:hidden">View site</span>
            </a>
            <NotificationBell />
          </div>
        </div>
        <main id="admin-main">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Sidebar({ user, pathname, onClose }: { user: AuthUser; pathname: string; onClose?: () => void }) {
  const { counts } = useAdminNotifications();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({ Content: true });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(OPEN_KEY);
      if (saved) setOpen(JSON.parse(saved));
    } catch {
      /* keep the default */
    }
  }, []);

  const toggle = (title: string, next: boolean) =>
    setOpen((current) => {
      const updated = { ...current, [title]: next };
      try {
        localStorage.setItem(OPEN_KEY, JSON.stringify(updated));
      } catch {
        /* not remembered */
      }
      return updated;
    });

  const term = query.trim().toLowerCase();
  const matches = (item: NavItem) => !term || item.label.toLowerCase().includes(term);
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter(matches) })).filter((g) => g.items.length);

  return (
    <div className="on-dark flex h-full flex-col bg-[#0B1424] text-white">
      <div className="flex h-14 shrink-0 items-center justify-between px-4">
        <Link to="/admin" aria-label="Admin dashboard">
          <img src="/hunow-logo.svg" alt="HU NOW" width={940} height={475} className="h-9 w-auto" />
        </Link>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close menu" className="grid size-10 place-items-center rounded-lg hover:bg-white/10">
            <X size={20} />
          </button>
        )}
      </div>

      <div className="px-3 pb-2">
        <label className="flex h-9 items-center gap-2 rounded-lg bg-white/[0.07] px-3 text-white/60 focus-within:outline-2 focus-within:outline-accent">
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Find an admin page"
            placeholder="Find a page"
            className="min-w-0 flex-1 bg-transparent text-sm text-white placeholder:text-white/55 focus:outline-none"
          />
        </label>
      </div>

      <nav aria-label="Admin" className="flex-1 overflow-y-auto overscroll-contain px-3 pb-4 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.2)_transparent]">
        <ul className="space-y-0.5">
          {TOP_ITEMS.filter(matches).map((item) => (
            <SidebarLink key={item.to} item={item} active={isActive(item.to, pathname)} count={item.badge ? counts[item.badge] : 0} />
          ))}
        </ul>
        {groups.map((group) => {
          const hasActive = group.items.some((i) => isActive(i.to, pathname));
          const expanded = Boolean(term) || (open[group.title] ?? hasActive);
          const waiting = group.items.reduce((sum, i) => sum + (i.badge ? counts[i.badge] : 0), 0);
          return (
            <div key={group.title} className="mt-4">
              <button
                type="button"
                onClick={() => toggle(group.title, !expanded)}
                aria-expanded={expanded}
                className="flex h-8 w-full items-center gap-2 rounded-lg px-3 text-[13px] font-semibold text-white/65 hover:text-white"
              >
                {group.title}
                {!expanded && waiting > 0 && <Count value={waiting} />}
                <ChevronDown size={15} className={`ml-auto transition-transform ${expanded ? "" : "-rotate-90"}`} aria-hidden="true" />
              </button>
              {expanded && (
                <ul className="mt-0.5 space-y-0.5">
                  {group.items.map((item) => (
                    <SidebarLink key={item.to} item={item} active={isActive(item.to, pathname)} count={item.badge ? counts[item.badge] : 0} />
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        {term && !groups.length && !TOP_ITEMS.some(matches) && (
          <p className="px-3 py-4 text-sm text-white/65">No page called "{query}".</p>
        )}
      </nav>

      <div className="flex shrink-0 items-center gap-3 border-t border-white/10 p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-[#0B1424]">
          {(user.name || user.email).charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{user.name || "Admin"}</span>
          <span className="block truncate text-[12px] text-white/60">{user.email}</span>
        </span>
        <button
          type="button"
          aria-label="Sign out"
          title="Sign out"
          onClick={() => {
            void signOutUser().then(() => {
              window.location.href = "/";
            });
          }}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
        >
          <LogOut size={17} />
        </button>
      </div>
    </div>
  );
}

function Count({ value }: { value: number }) {
  return (
    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1.5 text-[11px] font-bold leading-none text-[#0B1424]">
      {value > 99 ? "99+" : value}
    </span>
  );
}

function SidebarLink({ item, active, count }: { item: NavItem; active: boolean; count: number }) {
  const Icon = item.icon;
  return (
    <li>
      <Link
        to={item.to}
        activeOptions={{ exact: item.to === "/admin" }}
        aria-current={active ? "page" : undefined}
        className={`flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors ${
          active ? "bg-white/[0.12] text-white" : "text-white/80 hover:bg-white/[0.06] hover:text-white"
        }`}
      >
        <Icon size={17} className={`shrink-0 ${active ? "text-accent" : "text-white/60"}`} aria-hidden="true" />
        <span className="flex-1 truncate">{item.label}</span>
        {count > 0 && <Count value={count} />}
      </Link>
    </li>
  );
}

export function AdminHeader({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 px-6 pb-2 pt-7 md:px-10">
      <div>
        <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 max-w-2xl text-[15px] text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function StatCard({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
}) {
  return (
    <div className={`rounded-xl border bg-white p-5 ${accent ? "border-accent border-l-4" : "border-border"}`}>
      <div className="text-sm text-muted-foreground">{label}</div>
      <div className="mt-1 text-3xl font-bold leading-none tracking-tight tabular-nums">{value}</div>
    </div>
  );
}

export function AdminTable({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-white">
      <table className="w-full text-sm">
        <thead className="border-b border-border bg-muted/50">
          <tr>
            {headers.map((h) => (
              <th
                key={h}
                className="whitespace-nowrap px-4 py-3 text-left text-[13px] font-semibold text-muted-foreground"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-t border-border hover:bg-foreground/[0.03]">
              {row.map((cell, j) => (
                <td key={j} className="px-4 py-3 align-middle">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <div className="py-12 text-center text-sm text-muted-foreground">
          Nothing here yet.
        </div>
      )}
    </div>
  );
}

export function AdminField({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="block space-y-1">
      <span className="block text-sm font-medium">
        {label}
      </span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

export function AdminFormPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-6 rounded-xl border border-border bg-white p-5 md:p-7">
      <h3 className="mb-5 text-lg font-semibold">{title}</h3>
      {children}
    </div>
  );
}

export function AdminStatus({ status }: { status: string }) {
  const live = ["published", "active", "approved"].includes(status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium ${live ? "bg-emerald-100 text-emerald-900" : "bg-muted text-foreground"}`}
    >
      <span className={`size-1.5 rounded-full ${live ? "bg-emerald-600" : "bg-foreground/40"}`} aria-hidden="true" />
      {status.charAt(0).toUpperCase() + status.slice(1)}
    </span>
  );
}

export const adminInput =
  "w-full rounded-lg border border-foreground/20 bg-white px-3.5 py-2.5 text-[15px] focus:border-foreground focus:outline-2 focus:outline-accent";
export const adminBtn =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-foreground px-4 py-2 text-sm font-semibold text-background transition-colors hover:bg-foreground/85 disabled:opacity-50";
export const adminBtnOutline =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-foreground/20 bg-white px-4 py-2 text-sm font-semibold text-foreground transition-colors hover:border-foreground disabled:opacity-50";
