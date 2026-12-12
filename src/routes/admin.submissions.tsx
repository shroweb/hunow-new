import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Check, Inbox, Mail, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { optional, str } from "@/lib/search-params";
import { AdminHeader, AdminStatus, adminBtn, adminBtnOutline } from "@/components/admin/AdminLayout";
import { KIND, timeAgo, useAdminNotifications } from "@/components/admin/AdminNotifications";
import {
  approveAdminSubmission,
  getAdminSubmissions,
  rejectAdminSubmission,
  setAdminSubmissionStatus,
} from "@/lib/submissions.functions";
import type { Submission } from "@/types";

export const Route = createFileRoute("/admin/submissions")({
  validateSearch: (s: Record<string, unknown>) =>
    optional({ id: str(s.id) }),
  loader: async () => ({ submissions: await getAdminSubmissions() }),
  component: AdminInbox,
});

type View = "waiting" | "done";
type Kind = "all" | Submission["type"];

const KIND_TABS: { value: Kind; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "contact", label: "Messages" },
  { value: "event", label: "Events" },
  { value: "listing", label: "Places" },
];

const FIELD_LABELS: Record<string, string> = {
  enquiryType: "Type",
  ticketUrl: "Ticket link",
  openingHours: "Opening hours",
  email: "Business email",
};

const titleOf = (s: Submission) => (s.type === "contact" ? s.data.subject || s.title : s.title);

function AdminInbox() {
  const { submissions: loaded } = Route.useLoaderData();
  const { id } = Route.useSearch();
  const navigate = useNavigate({ from: "/admin/submissions" });
  const { items, refresh } = useAdminNotifications();
  const [submissions, setSubmissions] = useState<Submission[]>(loaded);
  const [view, setView] = useState<View>("waiting");
  const [kind, setKind] = useState<Kind>("all");
  const [busy, setBusy] = useState(false);

  // Something new arrived while this page was open
  useEffect(() => {
    if (!items.some((item) => !submissions.some((s) => s.id === item.id))) return;
    getAdminSubmissions()
      .then(setSubmissions)
      .catch(() => {});
  }, [items, submissions]);

  const inView = useMemo(
    () => submissions.filter((s) => (view === "waiting" ? s.status === "pending" : s.status !== "pending")),
    [submissions, view],
  );
  const list = inView.filter((s) => kind === "all" || s.type === kind);
  const selected = submissions.find((s) => s.id === id);

  // A link from a notification can point at something already dealt with
  useEffect(() => {
    if (!selected) return;
    setView(selected.status === "pending" ? "waiting" : "done");
    // Only when a different item is opened, not when this one changes state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id]);

  const select = (next?: string) => void navigate({ search: { id: next }, replace: true });

  async function run(submission: Submission, status: Submission["status"], action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      setSubmissions((all) => all.map((s) => (s.id === submission.id ? { ...s, status } : s)));
      toast.success(done);
      const next = list.find((s) => s.id !== submission.id);
      select(status === "pending" ? submission.id : next?.id);
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "That didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const waiting = submissions.filter((s) => s.status === "pending").length;

  return (
    <div>
      <AdminHeader
        title="Inbox"
        subtitle={waiting ? `${waiting} waiting for you` : "You're all caught up"}
      />
      <div className="px-6 pb-10 pt-4 md:px-10">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="Show">
            {(["waiting", "done"] as const).map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => {
                  setView(value);
                  select(undefined);
                }}
                className={`h-8 rounded-md px-3.5 text-sm font-medium ${view === value ? "bg-white shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {value === "waiting" ? `Waiting (${waiting})` : "Done"}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Type">
            {KIND_TABS.map((tab) => {
              const count = tab.value === "all" ? inView.length : inView.filter((s) => s.type === tab.value).length;
              return (
                <button
                  key={tab.value}
                  type="button"
                  aria-pressed={kind === tab.value}
                  onClick={() => setKind(tab.value)}
                  className={`h-9 rounded-lg px-3 text-sm font-medium ${kind === tab.value ? "bg-foreground text-background" : "hover:bg-foreground/5"}`}
                >
                  {tab.label} <span className="opacity-65 tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <div className={`self-start overflow-hidden rounded-xl border border-border bg-white ${selected ? "hidden xl:block" : ""}`}>
            {list.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <Inbox size={26} className="mx-auto mb-3 text-muted-foreground" aria-hidden="true" />
                <p className="font-medium">{view === "waiting" ? "Nothing waiting" : "Nothing here yet"}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {view === "waiting" ? "New messages and submissions will appear here." : "Anything you deal with moves here."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border xl:max-h-[calc(100vh-15rem)] xl:overflow-y-auto">
                {list.map((s) => {
                  const Icon = KIND[s.type].icon;
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        onClick={() => select(s.id)}
                        aria-current={s.id === id ? "true" : undefined}
                        className={`flex w-full gap-3 px-4 py-3.5 text-left ${s.id === id ? "bg-accent/15" : "hover:bg-foreground/[0.03]"}`}
                      >
                        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-muted">
                          <Icon size={16} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="truncate text-sm text-muted-foreground">
                              {KIND[s.type].label} · {s.contactName}
                            </span>
                            <time dateTime={s.createdAt} className="shrink-0 text-[13px] text-muted-foreground">
                              {timeAgo(s.createdAt)}
                            </time>
                          </span>
                          <span className="block truncate font-semibold">{titleOf(s)}</span>
                          <span className="block truncate text-sm text-muted-foreground">
                            {s.data.message || s.data.description || s.data.venue || s.data.address || ""}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className={`min-w-0 ${selected ? "" : "hidden xl:block"}`}>
            {selected ? (
              <Detail
                key={selected.id}
                submission={selected}
                busy={busy}
                onBack={() => select(undefined)}
                onApprove={() =>
                  run(
                    selected,
                    "approved",
                    () => approveAdminSubmission({ data: { submissionId: selected.id } }),
                    selected.type === "event" ? "Draft event created" : "Place created, ready to edit",
                  )
                }
                onDone={() =>
                  run(
                    selected,
                    "approved",
                    () => setAdminSubmissionStatus({ data: { submissionId: selected.id, status: "approved" } }),
                    "Marked as done",
                  )
                }
                onReject={() =>
                  run(
                    selected,
                    "rejected",
                    () => rejectAdminSubmission({ data: { submissionId: selected.id } }),
                    selected.type === "contact" ? "Dismissed" : "Rejected",
                  )
                }
                onReopen={() =>
                  run(
                    selected,
                    "pending",
                    () => setAdminSubmissionStatus({ data: { submissionId: selected.id, status: "pending" } }),
                    "Back in your inbox",
                  )
                }
              />
            ) : (
              <div className="grid min-h-64 place-items-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
                Choose something on the left to read it.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Detail({
  submission: s,
  busy,
  onBack,
  onApprove,
  onDone,
  onReject,
  onReopen,
}: {
  submission: Submission;
  busy: boolean;
  onBack: () => void;
  onApprove: () => void;
  onDone: () => void;
  onReject: () => void;
  onReopen: () => void;
}) {
  const isMessage = s.type === "contact";
  const body = s.data.message || s.data.description || "";
  const hidden = new Set(["message", "description", "subject", "title", "name", "contactName", "contactEmail"]);
  const details = Object.entries(s.data).filter(([key, value]) => value?.trim() && !hidden.has(key));
  const reply = `mailto:${s.contactEmail}?subject=${encodeURIComponent(`Re: ${titleOf(s)}`)}`;
  const statusLabel = s.status === "pending" ? "waiting" : s.status === "approved" ? (isMessage ? "done" : "approved") : isMessage ? "dismissed" : "rejected";

  return (
    <article className="rounded-xl border border-border bg-white">
      <div className="p-5 md:p-7">
        <button
          type="button"
          onClick={onBack}
          className="mb-4 -ml-2 inline-flex h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-foreground/5 xl:hidden"
        >
          <ArrowLeft size={17} /> All
        </button>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span>{KIND[s.type].label}</span>
          <AdminStatus status={statusLabel} />
          <time dateTime={s.createdAt}>
            {new Date(s.createdAt).toLocaleString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </div>
        <h2 className="mt-2 text-2xl font-bold leading-tight tracking-tight break-words">{titleOf(s)}</h2>
        <p className="mt-2 text-[15px]">
          <span className="font-medium">{s.contactName}</span>{" "}
          <a href={reply} className="break-all underline underline-offset-4">
            {s.contactEmail}
          </a>
        </p>

        {details.length > 0 && (
          <dl className="mt-5 grid gap-x-6 gap-y-3 border-t border-border pt-5 sm:grid-cols-2">
            {details.map(([key, value]) => (
              <div key={key} className="min-w-0">
                <dt className="text-sm text-muted-foreground">
                  {FIELD_LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1)}
                </dt>
                <dd className="text-[15px] font-medium break-words">
                  {/^https?:\/\//.test(value) ? (
                    <a href={value} target="_blank" rel="noreferrer noopener" className="underline underline-offset-4">
                      {value}
                    </a>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}

        {body && (
          <div className="mt-5 max-w-[70ch] whitespace-pre-wrap border-t border-border pt-5 text-[15px] leading-relaxed break-words">
            {body}
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 rounded-b-xl border-t border-border bg-muted/40 px-5 py-4 md:px-7">
        {s.status === "pending" && !isMessage && (
          <button type="button" disabled={busy} onClick={onApprove} className={adminBtn}>
            <Check size={16} /> {s.type === "event" ? "Approve and make a draft" : "Approve and add place"}
          </button>
        )}
        <a href={reply} className={s.status === "pending" && isMessage ? adminBtn : adminBtnOutline}>
          <Mail size={16} /> Reply
        </a>
        {s.status === "pending" && isMessage && (
          <button type="button" disabled={busy} onClick={onDone} className={adminBtnOutline}>
            <Check size={16} /> Mark as done
          </button>
        )}
        {s.status === "pending" && (
          <button type="button" disabled={busy} onClick={onReject} className={adminBtnOutline}>
            <X size={16} /> {isMessage ? "Dismiss" : "Reject"}
          </button>
        )}
        {s.status === "approved" && !isMessage && (
          <Link to={s.type === "event" ? "/admin/events" : "/admin/listings"} className={adminBtn}>
            Edit in {s.type === "event" ? "Events" : "Places"}
          </Link>
        )}
        {(s.status === "rejected" || (s.status === "approved" && isMessage)) && (
          <button type="button" disabled={busy} onClick={onReopen} className={adminBtnOutline}>
            <RotateCcw size={16} /> Put back in inbox
          </button>
        )}
      </div>
    </article>
  );
}
