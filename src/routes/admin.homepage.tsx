import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, ExternalLink, Pin, PinOff, Star } from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, adminBtn, adminBtnOutline, adminInput } from "@/components/admin/AdminLayout";
import { getSettings, saveSetting } from "@/lib/settings.functions";
import { setStoryOnHome } from "@/lib/admin-home.functions";
import { HOME_SETTINGS, MAX_LEADS, chosenLeadIds, curateHomeEvents, curateHomeStories, idList } from "@/lib/home-curation";
import { SEASONS, parseSeasonOverrides, resolvedSeasons, seasonIsLive, type SeasonMode, type SeasonOverrides } from "@/lib/seasons";
import { SEASONAL_PAGES, currentWindow, rangeLabel } from "@/lib/seasonal-pages";
import { setState, useStore } from "@/lib/store";
import { articlePath } from "@/lib/taxonomy";
import type { Article, EventItem } from "@/types";

export const Route = createFileRoute("/admin/homepage")({
  loader: async () => ({ settings: (await getSettings()) as Record<string, string> }),
  component: HomepageAdmin,
});

const panel = "rounded-xl border border-border bg-white p-5 md:p-6";
const londonToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
const shortDate = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function HomepageAdmin() {
  const { settings: loaded } = Route.useLoaderData();
  const [settings, setSettings] = useState<Record<string, string>>(loaded);
  const articles = useStore((s) => s.articles);
  const events = useStore((s) => s.events);
  const today = londonToday();

  const save = async (key: string, value: string, message: string) => {
    const before = settings[key];
    setSettings((s) => ({ ...s, [key]: value }));
    try {
      await saveSetting({ data: { key, value } });
      if (message) toast.success(message, { description: "The live homepage updates within a couple of minutes." });
      return true;
    } catch {
      setSettings((s) => ({ ...s, [key]: before }));
      toast.error("That didn't save. Please try again.");
      return false;
    }
  };

  const setHidden = async (article: Article, hidden: boolean) => {
    setState((s) => ({ ...s, articles: s.articles.map((a) => (a.id === article.id ? { ...a, hideFromHome: hidden } : a)) }), { persist: false });
    try {
      await setStoryOnHome({ data: { id: article.id, hidden } });
      toast.success(hidden ? "Hidden from the homepage" : "Back on the homepage");
    } catch {
      setState((s) => ({ ...s, articles: s.articles.map((a) => (a.id === article.id ? { ...a, hideFromHome: !hidden } : a)) }), { persist: false });
      toast.error("That didn't save. Please try again.");
    }
  };

  const published = articles.filter((a) => a.status === "published");
  const stories = curateHomeStories(articles, settings, today);
  const homeEvents = curateHomeEvents(events, settings, today, 6);
  const pinnedStories = idList(settings[HOME_SETTINGS.pinnedStories]);
  const pinnedEvents = idList(settings[HOME_SETTINGS.pinnedEvents]);
  const hiddenEvents = idList(settings[HOME_SETTINGS.hiddenEvents]);
  const leadIds = chosenLeadIds(settings);

  const toggleIn = (key: string, list: string[], id: string, on: boolean, max?: number) => {
    const next = on ? [...list.filter((x) => x !== id), id] : list.filter((x) => x !== id);
    if (max && next.length > max) {
      toast.error(`You can pin up to ${max}. Unpin one first.`);
      return null;
    }
    return save(key, next.join(","), on ? "Pinned" : "Unpinned");
  };
  // Top slider. A story can't be in the slider and pinned at once; a leftover pin would quietly use up a slot
  const saveLeads = (next: string[], message: string) => save(HOME_SETTINGS.leads, next.join(","), message);
  const toggleLead = async (id: string) => {
    if (leadIds.includes(id)) {
      const next = leadIds.filter((x) => x !== id);
      await saveLeads(next, next.length ? "Taken out of the slider" : "Back to automatic");
      return;
    }
    if (leadIds.length >= MAX_LEADS) {
      toast.error(`The slider holds up to ${MAX_LEADS} stories. Take one out first.`);
      return;
    }
    const saved = await saveLeads([...leadIds, id], leadIds.length ? "Added to the slider" : "Main story set");
    if (saved && pinnedStories.includes(id)) {
      await save(HOME_SETTINGS.pinnedStories, pinnedStories.filter((x) => x !== id).join(","), "");
    }
  };
  const moveLead = (id: string, by: number) => {
    const i = leadIds.indexOf(id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= leadIds.length) return;
    const next = [...leadIds];
    [next[i], next[j]] = [next[j], next[i]];
    void saveLeads(next, "Order saved");
  };
  const move = (key: string, list: string[], id: string, by: number) => {
    const i = list.indexOf(id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    void save(key, next.join(","), "Order saved");
  };

  return (
    <div>
      <AdminHeader
        title="Homepage"
        subtitle="Choose what leads, pin stories and events, hide anything, and set when seasonal stories appear."
        action={
          <a href="/" target="_blank" rel="noreferrer" className={adminBtnOutline}>
            <ExternalLink size={16} /> Open homepage
          </a>
        }
      />
      <div className="space-y-6 px-6 pb-12 pt-4 md:px-10">
        {/* What's showing now */}
        <section className={panel} aria-labelledby="now">
          <h2 id="now" className="text-lg font-semibold">Showing now</h2>
          <p className="mb-4 text-sm text-muted-foreground">What visitors see at the top of the homepage today.</p>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
            <div className="rounded-lg border border-border p-4">
              <div className="mb-2 flex items-center justify-between gap-2 text-sm text-muted-foreground">
                <span>
                  {stories.leads.length > 1 ? `Top slider · ${stories.leads.length} stories` : "Main story"} ·{" "}
                  {stories.leadIsChosen ? "chosen by you" : "automatic"}
                </span>
                {leadIds.length > 0 && (
                  <button type="button" onClick={() => void saveLeads([], "Back to automatic")} className="underline underline-offset-4">
                    Back to automatic
                  </button>
                )}
              </div>
              {stories.leads.length === 0 ? (
                <p className="text-sm">No stories published.</p>
              ) : (
                <ol className="space-y-1.5">
                  {stories.leads.map((a, i) => (
                    <li key={a.id} className="flex items-center gap-2">
                      {stories.leads.length > 1 && <span className="w-5 shrink-0 text-sm tabular-nums text-muted-foreground">{i + 1}</span>}
                      <StoryLine article={a} big={i === 0} />
                    </li>
                  ))}
                </ol>
              )}
              {leadIds.length > stories.leads.length && stories.leadIsChosen && (
                <p className="mt-2 text-sm text-muted-foreground">
                  {leadIds.length - stories.leads.length} chosen {leadIds.length - stories.leads.length === 1 ? "story is" : "stories are"} hidden or unpublished, so left out.
                </p>
              )}
            </div>
            <div className="rounded-lg border border-border p-4">
              <div className="mb-2 text-sm text-muted-foreground">Under the main story</div>
              <ul className="space-y-2">
                {stories.side.map((a) => (
                  <li key={a.id} className="flex items-center gap-2">
                    {pinnedStories.includes(a.id) && <Pin size={14} className="shrink-0" aria-label="Pinned" />}
                    <StoryLine article={a} />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Stories */}
        <section className={panel} aria-labelledby="stories">
          <h2 id="stories" className="text-lg font-semibold">Stories</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Star a story to put it at the top. Star up to {MAX_LEADS} and they take turns in a slider, in the order shown.
            Pin up to three under it, or hide any from the homepage. Everything else is picked automatically: seasonal
            stories first when their season is on, then the newest.
          </p>
          <StoryPicker
            articles={published}
            leadIds={leadIds}
            pinned={pinnedStories}
            onLead={(id) => void toggleLead(id)}
            onMoveLead={moveLead}
            onPin={(id, on) => toggleIn(HOME_SETTINGS.pinnedStories, pinnedStories, id, on, 3)}
            onMove={(id, by) => move(HOME_SETTINGS.pinnedStories, pinnedStories, id, by)}
            onHide={setHidden}
          />
        </section>

        {/* Events */}
        <section className={panel} aria-labelledby="events">
          <h2 id="events" className="text-lg font-semibold">Coming up in Hull</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Six events show on the homepage. Pinned ones go first; the rest are the soonest, mixed across venues.
          </p>
          <ol className="mb-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {homeEvents.map((e, i) => (
              <li key={e.id} className="flex items-start gap-3 rounded-lg border border-border p-3">
                <span className="mt-0.5 text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {shortDate(e.startDate)} · {e.locationName}
                    {pinnedEvents.includes(e.id) ? " · pinned" : ""}
                  </span>
                </span>
                <button
                  type="button"
                  title="Hide from the homepage"
                  aria-label={`Hide ${e.title} from the homepage`}
                  onClick={() => toggleIn(HOME_SETTINGS.hiddenEvents, hiddenEvents, e.id, true)}
                  className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-foreground/5"
                >
                  <EyeOff size={16} />
                </button>
              </li>
            ))}
          </ol>
          <EventPicker
            events={events}
            today={today}
            pinned={pinnedEvents}
            hidden={hiddenEvents}
            onPin={(id, on) => toggleIn(HOME_SETTINGS.pinnedEvents, pinnedEvents, id, on, 6)}
            onMove={(id, by) => move(HOME_SETTINGS.pinnedEvents, pinnedEvents, id, by)}
            onUnhide={(id) => toggleIn(HOME_SETTINGS.hiddenEvents, hiddenEvents, id, false)}
          />
        </section>

        <Seasons settings={settings} articles={published} today={today} onSave={async (value) => void (await save(HOME_SETTINGS.seasons, value, "Seasons saved"))} />

        {/* Seasonal landing pages */}
        <section className={panel} aria-labelledby="landing">
          <h2 id="landing" className="text-lg font-semibold">Seasonal pages</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Pages that fill themselves with events for their dates. They're linked from What's On six weeks before.
          </p>
          <ul className="divide-y divide-border">
            {SEASONAL_PAGES.map((p) => {
              const w = currentWindow(p, today);
              return (
                <li key={p.slug} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <a href={`/${p.slug}`} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">
                    {p.name}
                  </a>
                  <span className="text-sm text-muted-foreground">{w ? rangeLabel(w.from, w.to) : "No dates yet for next year"}</span>
                </li>
              );
            })}
            {[
              ["Hull Fair", "/hull-fair"],
              ["Christmas lights", "/christmas-lights-switch-on"],
              ["Pride in Hull", "/hull-pride"],
              ["Humber Street Sesh", "/humber-street-sesh"],
              ["Freedom Festival", "/freedom-festival"],
              ["This weekend", "/whats-on-this-weekend"],
            ].map(([name, href]) => (
              <li key={href} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                <a href={href} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-4">
                  {name}
                </a>
                <span className="text-sm text-muted-foreground">Always available</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function StoryLine({ article, big = false }: { article: Article; big?: boolean }) {
  return (
    <a href={articlePath(article)} target="_blank" rel="noreferrer" className={`block min-w-0 truncate hover:underline ${big ? "text-lg font-semibold" : ""}`}>
      {article.title}
    </a>
  );
}

function StoryPicker({
  articles,
  leadIds,
  pinned,
  onLead,
  onMoveLead,
  onPin,
  onMove,
  onHide,
}: {
  articles: Article[];
  leadIds: string[];
  pinned: string[];
  onLead: (id: string) => void;
  onMoveLead: (id: string, by: number) => void;
  onPin: (id: string, on: boolean) => void;
  onMove: (id: string, by: number) => void;
  onHide: (a: Article, hidden: boolean) => void;
}) {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"all" | "hidden">("all");
  const list = useMemo(() => {
    const term = query.trim().toLowerCase();
    const order = (a: Article) =>
      leadIds.includes(a.id) ? leadIds.indexOf(a.id) : pinned.includes(a.id) ? 10 + pinned.indexOf(a.id) : 100;
    return articles
      .filter((a) => (show === "hidden" ? a.hideFromHome : true))
      .filter((a) => !term || a.title.toLowerCase().includes(term))
      .sort((a, b) => order(a) - order(b) || b.publishedAt.localeCompare(a.publishedAt));
  }, [articles, query, show, leadIds, pinned]);
  const hiddenCount = articles.filter((a) => a.hideFromHome).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find a story"
          aria-label="Find a story"
          className={`${adminInput} max-w-sm`}
        />
        <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="Show">
          {(["all", "hidden"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={show === v}
              onClick={() => setShow(v)}
              className={`h-8 rounded-md px-3 text-sm font-medium ${show === v ? "bg-white shadow-sm" : "text-muted-foreground"}`}
            >
              {v === "all" ? "All" : `Hidden (${hiddenCount})`}
            </button>
          ))}
        </div>
      </div>
      <ul className="max-h-[28rem] divide-y divide-border overflow-y-auto rounded-lg border border-border">
        {list.map((a) => {
          const slide = leadIds.indexOf(a.id);
          const isLead = slide >= 0;
          const pinIndex = pinned.indexOf(a.id);
          return (
            <li key={a.id} className={`flex flex-wrap items-center gap-2 px-3 py-2.5 ${a.hideFromHome ? "opacity-60" : ""}`}>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{a.title}</span>
                <span className="block text-sm text-muted-foreground">
                  {a.category} · {shortDate(a.publishedAt)}
                  {isLead
                    ? leadIds.length > 1
                      ? ` · slide ${slide + 1}`
                      : " · main story"
                    : pinIndex >= 0
                      ? ` · pinned ${pinIndex + 1}`
                      : ""}
                  {a.hideFromHome ? " · hidden" : ""}
                </span>
              </span>
              <IconButton
                label={isLead ? "Take out of the top slider" : leadIds.length ? "Add to the top slider" : "Make this the main story"}
                active={isLead}
                onClick={() => onLead(a.id)}
                disabled={a.hideFromHome && !isLead}
              >
                <Star size={16} />
              </IconButton>
              <IconButton label={pinIndex >= 0 ? "Unpin" : "Pin under the main story"} active={pinIndex >= 0} onClick={() => onPin(a.id, pinIndex < 0)} disabled={a.hideFromHome || isLead}>
                {pinIndex >= 0 ? <PinOff size={16} /> : <Pin size={16} />}
              </IconButton>
              {isLead && leadIds.length > 1 && (
                <>
                  <IconButton label="Earlier in the slider" onClick={() => onMoveLead(a.id, -1)} disabled={slide === 0}>
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton label="Later in the slider" onClick={() => onMoveLead(a.id, 1)} disabled={slide === leadIds.length - 1}>
                    <ArrowDown size={16} />
                  </IconButton>
                </>
              )}
              {pinIndex >= 0 && (
                <>
                  <IconButton label="Move up" onClick={() => onMove(a.id, -1)} disabled={pinIndex === 0}>
                    <ArrowUp size={16} />
                  </IconButton>
                  <IconButton label="Move down" onClick={() => onMove(a.id, 1)} disabled={pinIndex === pinned.length - 1}>
                    <ArrowDown size={16} />
                  </IconButton>
                </>
              )}
              <IconButton label={a.hideFromHome ? "Show on the homepage" : "Hide from the homepage"} onClick={() => onHide(a, !a.hideFromHome)}>
                {a.hideFromHome ? <Eye size={16} /> : <EyeOff size={16} />}
              </IconButton>
            </li>
          );
        })}
        {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No stories match.</li>}
      </ul>
    </div>
  );
}

function EventPicker({
  events,
  today,
  pinned,
  hidden,
  onPin,
  onMove,
  onUnhide,
}: {
  events: EventItem[];
  today: string;
  pinned: string[];
  hidden: string[];
  onPin: (id: string, on: boolean) => void;
  onMove: (id: string, by: number) => void;
  onUnhide: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const upcoming = events.filter((e) => e.status === "published" && !e.isAway && (e.endDate || e.startDate) >= today);
  const term = query.trim().toLowerCase();
  const matches = term
    ? upcoming.filter((e) => `${e.title} ${e.locationName}`.toLowerCase().includes(term)).slice(0, 12)
    : [];
  const byId = (id: string) => events.find((e) => e.id === id);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 font-semibold">Pin an event</h3>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by name or venue"
          aria-label="Search events to pin"
          className={adminInput}
        />
        {matches.length > 0 && (
          <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
            {matches.map((e) => (
              <li key={e.id} className="flex items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.title}</span>
                  <span className="block text-sm text-muted-foreground">
                    {shortDate(e.startDate)} · {e.locationName}
                  </span>
                </span>
                <button type="button" onClick={() => onPin(e.id, !pinned.includes(e.id))} className={adminBtnOutline}>
                  {pinned.includes(e.id) ? "Unpin" : "Pin"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="space-y-5">
        <div>
          <h3 className="mb-2 font-semibold">Pinned ({pinned.length})</h3>
          {pinned.length === 0 ? (
            <p className="text-sm text-muted-foreground">None. The soonest events show automatically.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {pinned.map((id, i) => {
                const e = byId(id);
                const past = e && (e.endDate || e.startDate) < today;
                return (
                  <li key={id} className="flex items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate">
                      {e?.title ?? "Deleted event"}
                      {past ? " (finished, not shown)" : ""}
                    </span>
                    <IconButton label="Move up" onClick={() => onMove(id, -1)} disabled={i === 0}>
                      <ArrowUp size={16} />
                    </IconButton>
                    <IconButton label="Move down" onClick={() => onMove(id, 1)} disabled={i === pinned.length - 1}>
                      <ArrowDown size={16} />
                    </IconButton>
                    <IconButton label="Unpin" onClick={() => onPin(id, false)}>
                      <PinOff size={16} />
                    </IconButton>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div>
          <h3 className="mb-2 font-semibold">Hidden from the homepage ({hidden.length})</h3>
          {hidden.length === 0 ? (
            <p className="text-sm text-muted-foreground">None.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {hidden.map((id) => (
                <li key={id} className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 truncate">{byId(id)?.title ?? "Deleted event"}</span>
                  <button type="button" onClick={() => onUnhide(id)} className={adminBtnOutline}>
                    Show again
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  active = false,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      disabled={disabled}
      className={`grid size-9 shrink-0 place-items-center rounded-md border disabled:opacity-30 ${active ? "border-foreground bg-foreground text-background" : "border-border hover:border-foreground"}`}
    >
      {children}
    </button>
  );
}

const md = (iso: string) => iso.slice(5, 10);

function Seasons({
  settings,
  articles,
  today,
  onSave,
}: {
  settings: Record<string, string>;
  articles: Article[];
  today: string;
  onSave: (value: string) => Promise<void> | void;
}) {
  const saved = parseSeasonOverrides(settings[HOME_SETTINGS.seasons]);
  const [draft, setDraft] = useState<SeasonOverrides>(saved);
  const seasons = resolvedSeasons(draft);
  const year = today.slice(0, 4);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (name: string, patch: { from?: string; to?: string; mode?: SeasonMode }) =>
    setDraft((d) => ({ ...d, [name]: { ...d[name], ...patch } }));

  return (
    <section className={panel} aria-labelledby="seasons">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="seasons" className="text-lg font-semibold">Seasons</h2>
          <p className="text-sm text-muted-foreground">
            Seasonal stories only appear on the homepage between these dates each year, and lead while they're on.
            Switch one on or off to override the dates.
          </p>
        </div>
        <div className="flex gap-2">
          {dirty && (
            <button type="button" onClick={() => setDraft(saved)} className={adminBtnOutline}>
              Undo changes
            </button>
          )}
          <button type="button" disabled={!dirty} onClick={() => onSave(JSON.stringify(draft))} className={adminBtn}>
            Save seasons
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="border-b border-border bg-muted/50 text-left text-[13px] text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-semibold">Season</th>
              <th className="px-3 py-2.5 font-semibold">From</th>
              <th className="px-3 py-2.5 font-semibold">To</th>
              <th className="px-3 py-2.5 font-semibold">On the homepage</th>
              <th className="px-3 py-2.5 font-semibold">Stories</th>
              <th className="px-3 py-2.5 font-semibold">Now</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {seasons.map((s) => {
              const count = articles.filter((a) => s.match.test(a.slug)).length;
              const live = seasonIsLive(s, today);
              const base = SEASONS.find((x) => x.name === s.name)!;
              return (
                <tr key={s.name}>
                  <td className="px-3 py-2.5 font-medium">
                    {s.hub ? (
                      <a href={s.hub} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                        {s.label}
                      </a>
                    ) : (
                      s.label
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="date"
                      aria-label={`${s.label} starts`}
                      value={`${year}-${s.from}`}
                      onChange={(e) => e.target.value && set(s.name, { from: md(e.target.value) })}
                      className="rounded-md border border-foreground/20 px-2 py-1.5"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      type="date"
                      aria-label={`${s.label} ends`}
                      value={`${year}-${s.to}`}
                      onChange={(e) => e.target.value && set(s.name, { to: md(e.target.value) })}
                      className="rounded-md border border-foreground/20 px-2 py-1.5"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`${s.label} on the homepage`}
                      value={s.mode}
                      onChange={(e) => set(s.name, { mode: e.target.value as SeasonMode })}
                      className="rounded-md border border-foreground/20 px-2 py-1.5"
                    >
                      <option value="auto">Between the dates</option>
                      <option value="on">Always on</option>
                      <option value="off">Always off</option>
                    </select>
                    {(s.from !== base.from || s.to !== base.to) && (
                      <button
                        type="button"
                        onClick={() => set(s.name, { from: base.from, to: base.to })}
                        className="ml-2 text-[13px] underline underline-offset-4"
                      >
                        Reset dates
                      </button>
                    )}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">{count}</td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[13px] font-medium ${live ? "bg-emerald-100 text-emerald-900" : "bg-muted"}`}>
                      <span className={`size-1.5 rounded-full ${live ? "bg-emerald-600" : "bg-foreground/40"}`} aria-hidden="true" />
                      {live ? "Showing" : "Hidden"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        The year in the date boxes is ignored: seasons repeat every year. A story belongs to a season if its web address
        includes the season's name, for example "hull-fair" or "christmas".
      </p>
    </section>
  );
}
