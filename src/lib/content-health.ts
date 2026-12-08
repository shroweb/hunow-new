import type { Article, EventItem, Listing } from "@/types";

/** One thing worth fixing, with the posts, events or places it applies to */
export interface ContentCheck {
  id: string;
  group: "Posts" | "Events" | "Places";
  label: string;
  why: string;
  editTo: "/admin/articles" | "/admin/events" | "/admin/listings";
  seo?: boolean;
  items: { id: string; title: string; meta?: string }[];
}

const plain = (html?: string) => (html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();


/** Every check, including ones with nothing to fix (filter on items.length to hide those) */
export function contentChecks(
  articles: Article[],
  events: EventItem[],
  listings: Listing[],
  today: string,
  now = new Date(),
): ContentCheck[] {
  const year = Number(today.slice(0, 4));
  const posts = articles.filter((a) => a.status === "published");
  const upcoming = events.filter(
    (e) => e.status === "published" && !e.isAway && (e.endDate || e.startDate) >= today,
  );
  const places = listings.filter((l) => !l.status || l.status === "published");
  const post = (a: Article) => ({ id: a.id, title: a.title, meta: a.category });
  const event = (e: EventItem) => ({ id: e.id, title: e.title, meta: `${e.startDate.slice(0, 10)}${e.locationName ? ` · ${e.locationName.slice(0, 40)}` : ""}` });
  const place = (l: Listing) => ({ id: l.id, title: l.name, meta: [l.category, l.area].filter(Boolean).join(" · ") });
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const checks: ContentCheck[] = [
    {
      id: "posts-overdue",
      group: "Posts",
      label: "Scheduled posts that didn't go live",
      why: "Their publish time passed more than a day ago. Open each one and publish it by hand.",
      editTo: "/admin/articles",
      items: articles
        .filter((a) => a.status === "scheduled" && a.scheduledFor && new Date(a.scheduledFor) < dayAgo)
        .map(post),
    },
    {
      id: "posts-no-image",
      group: "Posts",
      label: "Posts without a photo",
      why: "They show a plain panel on the homepage and nothing when shared.",
      editTo: "/admin/articles",
      items: posts.filter((a) => !a.featuredImage).map(post),
    },
    {
      id: "posts-no-summary",
      seo: true,
      group: "Posts",
      label: "Posts with a missing or short summary",
      why: "The summary sits under the headline on cards and is often what Google shows.",
      editTo: "/admin/articles",
      items: posts.filter((a) => !a.seo?.noIndex && plain(a.excerpt).length < 40 && !plain(a.seo?.description)).map(post),
    },
    {
      id: "posts-old-year",
      group: "Posts",
      label: "Posts with last year in the title",
      why: "A title like “Best of 2025” looks out of date in search results. Update it or the post.",
      editTo: "/admin/articles",
      items: posts
        .filter((a) => {
          const years = (a.title.match(/\b20\d\d\b/g) ?? []).map(Number);
          // Only the last couple of years: "Best of 2025" has gone stale, "City of Culture 2017" is history
          const latest = Math.max(...years);
          return years.length > 0 && latest < year && latest >= year - 2;
        })
        .map(post),
    },
    {
      id: "posts-no-credit",
      group: "Posts",
      label: "Wikimedia or Geograph photos without a credit",
      why: "Those photos are free to use only with a credit to the photographer.",
      editTo: "/admin/articles",
      items: posts
        .filter((a) => /wikimedia|wikipedia|geograph/i.test(a.featuredImage ?? "") && !a.imageCredit)
        .map(post),
    },
    {
      id: "events-no-image",
      group: "Events",
      label: "Upcoming events without a photo",
      why: "Event cards without a picture get far fewer clicks.",
      editTo: "/admin/events",
      items: upcoming.filter((e) => !e.featuredImage).map(event),
    },
    {
      id: "events-no-time",
      group: "Events",
      label: "Upcoming events without a start time",
      why: "People need to know when to turn up.",
      editTo: "/admin/events",
      items: upcoming.filter((e) => !e.startTime).map(event),
    },
    {
      id: "events-no-venue",
      group: "Events",
      label: "Upcoming events without a venue",
      why: "No venue means no map and no venue page link.",
      editTo: "/admin/events",
      items: upcoming.filter((e) => !e.locationName?.trim()).map(event),
    },
    {
      id: "events-no-price",
      group: "Events",
      label: "Upcoming events with no price or ticket link",
      why: "Mark them free, add a price, or link to tickets.",
      editTo: "/admin/events",
      items: upcoming.filter((e) => !e.isFree && !e.ticketUrl && !e.price?.trim()).map(event),
    },
    {
      id: "places-no-image",
      group: "Places",
      label: "Places without a photo",
      why: "They show a plain panel in guides and on the map.",
      editTo: "/admin/listings",
      items: places.filter((l) => !l.featuredImage).map(place),
    },
    {
      id: "places-short",
      group: "Places",
      label: "Places with little or no description",
      why: "A couple of sentences on what it's like and what to order helps people choose.",
      editTo: "/admin/listings",
      items: places.filter((l) => plain(l.description).length < 80).map(place),
    },
    {
      id: "places-no-contact",
      group: "Places",
      label: "Places with no website or phone number",
      why: "Visitors have no way to book or check opening times.",
      editTo: "/admin/listings",
      items: places.filter((l) => !l.website?.trim() && !l.phone?.trim()).map(place),
    },
    {
      id: "places-no-map",
      group: "Places",
      label: "Places missing from the map",
      why: "Without a map location they can't appear on maps or in “near me” results.",
      editTo: "/admin/listings",
      items: places
        .filter((l) => !(l.latitude && l.longitude) && !(l.coordinates?.lat && l.coordinates?.lng))
        .map(place),
    },
    {
      id: "places-no-hours",
      group: "Places",
      label: "Places without opening hours",
      why: "Opening hours are one of the first things people look for.",
      editTo: "/admin/listings",
      items: places.filter((l) => !l.openingHours?.trim() && !l.hours).map(place),
    },
  ];
  const seoGroups = [
    { group: "Posts", editTo: "/admin/articles", entries: posts.map((a) => ({ ...post(a), seo: a.seo, description: a.excerpt })) },
    { group: "Events", editTo: "/admin/events", entries: upcoming.map((e) => ({ ...event(e), seo: e.seo, description: e.description })) },
    { group: "Places", editTo: "/admin/listings", entries: places.map((l) => ({ ...place(l), seo: l.seo, description: l.description })) },
  ] as const;

  for (const { group, editTo, entries } of seoGroups) {
    const prefix = group.toLowerCase();
    if (group !== "Posts") checks.push(
      {
        id: `${prefix}-seo-description`,
        group,
        editTo,
        seo: true,
        label: "Pages without a specific search description",
        why: "Add a page summary or an SEO description so the page can supply a useful snippet.",
        items: entries.filter((item) => !item.seo?.noIndex && !plain(item.seo?.description || item.description)),
      },
    );
    checks.push(
      {
        id: `${prefix}-seo-indexing`,
        group,
        editTo,
        seo: true,
        label: "Review pages hidden from search",
        why: "These pages have noindex enabled. Keep it when the exclusion is intentional.",
        items: entries.filter((item) => item.seo?.noIndex),
      },
      {
        id: `${prefix}-seo-canonical`,
        group,
        editTo,
        seo: true,
        label: "Review canonical overrides",
        why: "Check that each override points to the preferred version of this page.",
        items: entries.filter((item) => item.seo?.canonicalUrl),
      },
    );
  }

  return checks;
}
