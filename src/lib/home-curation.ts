import type { Article, EventItem } from "@/types";
import { isInSeason, parseSeasonOverrides, seasonOf } from "@/lib/seasons";

/** Settings that steer the homepage, all edited in Admin → Homepage. */
export const HOME_SETTINGS = {
  /** Stories in the slider at the top of the homepage, in order (up to MAX_LEADS) */
  leads: "home_lead_article_ids",
  /** The single main story from before the slider; still read until the slider is first saved */
  lead: "home_lead_article_id",
  pinnedStories: "home_pinned_article_ids",
  pinnedEvents: "home_pinned_event_ids",
  hiddenEvents: "home_hidden_event_ids",
  seasons: "home_seasons",
} as const;

export const idList = (raw?: string) => (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export const MAX_LEADS = 5;

/** The stories chosen for the top slider, in order. Empty means pick one automatically. */
export function chosenLeadIds(settings: Record<string, string>) {
  const ids = settings[HOME_SETTINGS.leads] !== undefined
    ? idList(settings[HOME_SETTINGS.leads])
    : idList(settings[HOME_SETTINGS.lead]);
  return [...new Set(ids)].slice(0, MAX_LEADS);
}

export const storyImage = (a: Article) => a.featuredImage || "/hull-marina-hero.jpg";

function cleanVenue(value?: string) {
  const first = (value ?? "").split(/[.\n]/)[0].trim();
  return first.length > 45 ? first.slice(0, 45) : first;
}

export function curateHomeEvents(events: EventItem[], settings: Record<string, string>, today: string, limit = 6) {
  const overrides = parseSeasonOverrides(settings[HOME_SETTINGS.seasons]);
  const hidden = new Set(idList(settings[HOME_SETTINGS.hiddenEvents]));
  const upcoming = events
    .filter(
      (e) =>
        e.status === "published" &&
        !e.isAway &&
        !hidden.has(e.id) &&
        (e.endDate || e.startDate) >= today &&
        (seasonOf(e.slug) !== "fair" || isInSeason(e.slug, today, overrides)),
    )
    .sort((a, b) => {
      const at = a.startDate < today ? today : a.startDate;
      const bt = b.startDate < today ? today : b.startDate;
      return at.localeCompare(bt) || (a.startTime || "").localeCompare(b.startTime || "");
    });

  // Pinned events come first, in the order they were pinned
  const pinned = idList(settings[HOME_SETTINGS.pinnedEvents])
    .map((id) => upcoming.find((e) => e.id === id))
    .filter((e): e is EventItem => Boolean(e));
  const pinnedIds = new Set(pinned.map((e) => e.id));

  const seenTitles = new Set(pinned.map((e) => e.title.toLowerCase().trim()));
  const unique: EventItem[] = [];
  for (const e of upcoming) {
    const key = e.title.toLowerCase().trim();
    if (pinnedIds.has(e.id) || seenTitles.has(key)) continue;
    seenTitles.add(key);
    unique.push(e);
  }
  // The soonest, with no venue taking more than half the slots until others run out
  const perVenue = Math.ceil(limit / 2);
  const venueCounts = new Map<string, number>();
  const picked: EventItem[] = [];
  const overflow: EventItem[] = [];
  const room = limit - pinned.length;
  for (const e of unique.slice(0, limit * 3)) {
    const venue = cleanVenue(e.locationName).toLowerCase();
    const count = venueCounts.get(venue) ?? 0;
    if (count < perVenue && picked.length < room) {
      venueCounts.set(venue, count + 1);
      picked.push(e);
    } else overflow.push(e);
  }
  picked.push(...overflow.slice(0, room - picked.length));
  return [...pinned, ...picked.sort((a, b) => a.startDate.localeCompare(b.startDate))].slice(0, limit);
}

export function curateHomeStories(
  articles: Article[],
  settings: Record<string, string>,
  today: string,
  mostReadIds: string[] = [],
) {
  const overrides = parseSeasonOverrides(settings[HOME_SETTINGS.seasons]);
  const published = articles.filter((a) => a.status === "published");
  // Seasonal guides leave the front page when their season ends
  const current = published.filter((a) => !a.hideFromHome && isInSeason(a.slug, today, overrides));
  const newestFirst = [...current].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  // What is about to happen leads: Christmas guides in December, fair guides in October
  const timely = newestFirst.filter((a) => seasonOf(a.slug));
  const ranked = [...timely, ...newestFirst.filter((a) => !seasonOf(a.slug))];

  // Chosen stories lead in the order given; a hidden or unpublished one is skipped
  const chosen = chosenLeadIds(settings)
    .map((id) => published.find((a) => a.id === id && !a.hideFromHome))
    .filter((a): a is Article => Boolean(a));
  const automatic = ranked.find((a) => a.isFeatured) ?? ranked[0];
  const leads = chosen.length ? chosen : automatic ? [automatic] : [];
  const lead = leads[0] as Article | undefined;
  const leadIds = new Set(leads.map((a) => a.id));
  // Pinning is a deliberate choice, so it beats the season dates (but not "hide")
  const pinned = idList(settings[HOME_SETTINGS.pinnedStories])
    .map((id) => published.find((a) => a.id === id && !a.hideFromHome))
    .filter((a): a is Article => Boolean(a) && !leadIds.has(a!.id))
    .slice(0, 3);
  const remaining = ranked.filter((a) => !leadIds.has(a.id) && !pinned.some((p) => p.id === a.id));

  const usedImages = new Set<string>([...leads, ...pinned].map((a) => storyImage(a)));
  const pickDistinct = (pool: Article[], count: number): Article[] => {
    const picked: Article[] = [];
    const spare: Article[] = [];
    for (const a of pool) {
      if (picked.length >= count) break;
      if (usedImages.has(storyImage(a))) spare.push(a);
      else {
        usedImages.add(storyImage(a));
        picked.push(a);
      }
    }
    return [...picked, ...spare.slice(0, count - picked.length)];
  };

  const side = [...pinned, ...pickDistinct(remaining, 3 - pinned.length)];
  const sideIds = new Set(side.map((a) => a.id));
  const latest = pickDistinct(remaining.filter((a) => !sideIds.has(a.id)), 4);
  // Real page views from the last 30 days, in order
  const mostRead = mostReadIds
    .map((id) => current.find((a) => a.id === id))
    .filter((a): a is Article => Boolean(a))
    .slice(0, 4);

  return { lead, leads, leadIsChosen: chosen.length > 0, side, latest, mostRead };
}
