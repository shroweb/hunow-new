import { Link } from "@tanstack/react-router";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, BellRing, CalendarDays, MapPin, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import {
  getAdminNotifications,
  type AdminNotification,
  type AdminNotifications,
} from "@/lib/admin-notifications.functions";

const SEEN_KEY = "hunow-admin-notifications-seen";
const POLL_MS = 60_000;
const EMPTY: AdminNotifications = { items: [], counts: { inbox: 0, comments: 0, claims: 0, reviews: 0 } };

export const KIND = {
  contact: { label: "Message", icon: MessageSquare },
  event: { label: "Event", icon: CalendarDays },
  listing: { label: "Place", icon: MapPin },
} as const;

export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function readSeen(): string {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
}

interface NotificationState extends AdminNotifications {
  unread: number;
  isUnread: (item: AdminNotification) => boolean;
  markSeen: () => void;
  refresh: () => void;
}

const Context = createContext<NotificationState>({
  ...EMPTY,
  unread: 0,
  isUnread: () => false,
  markSeen: () => {},
  refresh: () => {},
});

export const useAdminNotifications = () => useContext(Context);

export function AdminNotificationsProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AdminNotifications>(EMPTY);
  const [seen, setSeen] = useState("");
  const known = useRef<Set<string> | null>(null);

  const refresh = useCallback(() => {
    getAdminNotifications()
      .then((next) => {
        if (known.current) {
          for (const item of next.items.filter((i) => !known.current?.has(i.id)).slice(0, 3)) announce(item);
        }
        known.current = new Set([...(known.current ?? []), ...next.items.map((i) => i.id)]);
        setData(next);
      })
      .catch(() => {
        /* keep showing the last known state */
      });
  }, []);

  useEffect(() => {
    setSeen(readSeen());
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    const onFocus = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);

  const isUnread = (item: AdminNotification) => item.createdAt > seen;
  const unread = data.items.filter(isUnread).length;

  const markSeen = () => {
    const latest = data.items.reduce((max, i) => (i.createdAt > max ? i.createdAt : max), seen);
    setSeen(latest);
    try {
      localStorage.setItem(SEEN_KEY, latest);
    } catch {
      /* unread marks just last for this visit */
    }
  };

  return (
    <Context.Provider value={{ ...data, unread, isUnread, markSeen, refresh }}>{children}</Context.Provider>
  );
}

function announce(item: AdminNotification) {
  const heading = `New ${KIND[item.kind].label.toLowerCase()} from ${item.from}`;
  toast(heading, {
    description: item.title,
    duration: 10_000,
    action: { label: "Open", onClick: () => window.location.assign(`/admin/submissions?id=${item.id}`) },
  });
  if (document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
    try {
      const alert = new Notification(heading, { body: item.title, icon: "/icon-192.png", tag: item.id });
      alert.onclick = () => {
        window.focus();
        window.location.assign(`/admin/submissions?id=${item.id}`);
      };
    } catch {
      /* some phones only allow these from the installed app */
    }
  }
}

export function NotificationBell({ className = "" }: { className?: string }) {
  const { items, unread, isUnread, markSeen } = useAdminNotifications();
  const [open, setOpen] = useState(false);
  const [permission, setPermission] = useState<string>("unsupported");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ("Notification" in window) setPermission(Notification.permission);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  });

  // Marked as seen on closing, so the dots stay visible while the list is being read
  function close() {
    setOpen(false);
    markSeen();
  }

  return (
    <div ref={box} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        className="relative grid size-10 place-items-center rounded-lg hover:bg-foreground/5"
      >
        {unread ? <BellRing size={19} /> : <Bell size={19} />}
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#D92D20] px-1 text-[11px] font-bold leading-none text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-[15px] font-semibold">Notifications</h2>
            <Link to="/admin/submissions" onClick={close} className="text-sm underline underline-offset-4">
              Open inbox
            </Link>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing waiting for you.</p>
          ) : (
            <ul className="max-h-[22rem] divide-y divide-border overflow-y-auto">
              {items.slice(0, 8).map((item) => {
                const Icon = KIND[item.kind].icon;
                return (
                  <li key={item.id}>
                    <Link
                      to="/admin/submissions"
                      search={{ id: item.id }}
                      onClick={close}
                      className="flex gap-3 px-4 py-3 hover:bg-foreground/[0.03]"
                    >
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-muted">
                        <Icon size={15} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{item.title}</span>
                        <span className="block truncate text-[13px] text-muted-foreground">
                          {KIND[item.kind].label} from {item.from} · {timeAgo(item.createdAt)}
                        </span>
                      </span>
                      {isUnread(item) && (
                        <span className="mt-2 size-2 shrink-0 rounded-full bg-[#D92D20]" aria-label="New" />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {permission === "default" && (
            <button
              type="button"
              onClick={() => void Notification.requestPermission().then(setPermission)}
              className="block w-full border-t border-border px-4 py-3 text-left text-sm font-medium hover:bg-foreground/[0.03]"
            >
              Alert me on this computer when something arrives
            </button>
          )}
        </div>
      )}
    </div>
  );
}
