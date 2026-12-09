import { articlePath } from "@/lib/taxonomy";
import type { Article, EventItem, Listing } from "@/types";

const norm = (value = "") => value.toLowerCase().trim();

// Words nearly every HU NOW title shares; matching on them makes unrelated stories look related
const STOPWORDS = new Set(
  "hull the and for with your what where when how best guide guides dates times tickets prices opening this that from into east yorkshire city near 2025 2026 2027 events event things"
    .split(" "),
);

function tokenSet(values: Array<string | undefined>) {
  return new Set(
    values.flatMap((value) => norm(value).split(/[^a-z0-9]+/)).filter((value) => value.length > 2 && !STOPWORDS.has(value)),
  );
}

function overlap(a: Set<string>, b: Set<string>) {
  let score = 0;
  for (const item of a) if (b.has(item)) score += 1;
  return score;
}

function articleTokens(article: Article) {
  return tokenSet([
    article.title,
    article.category,
    article.subcategory,
    article.series,
    ...(article.tags ?? []),
  ]);
}

function eventTokens(event: EventItem) {
  return tokenSet([event.title, event.category, event.locationName, event.address]);
}

function listingTokens(listing: Listing) {
  return tokenSet([
    listing.name,
    listing.category,
    listing.area,
    listing.address,
    ...(listing.tags ?? []),
  ]);
}

function rank<T extends { id: string; isFeatured?: boolean }>(
  items: T[],
  score: (item: T) => number,
  limit: number,
) {
  return items
    .map((item) => ({ item, score: score(item) + (item.isFeatured ? 0.5 : 0) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function isUpcomingEvent(item: EventItem) {
  return item.status === "published" && (item.endDate || item.startDate) >= todayIso();
}

/** Upcoming events with repeats (same title, different dates) reduced to the next date */
function nextOfEachEvent(events: EventItem[]) {
  const soonest = new Map<string, EventItem>();
  for (const event of events.filter(isUpcomingEvent)) {
    const key = norm(event.title);
    const seen = soonest.get(key);
    if (!seen || event.startDate < seen.startDate) soonest.set(key, event);
  }
  return [...soonest.values()];
}

export function relatedForArticle(input: {
  article: Article;
  articles: Article[];
  events: EventItem[];
  listings: Listing[];
  limit?: number;
}) {
  const tokens = articleTokens(input.article);
  const articleText = norm(
    `${input.article.title} ${input.article.excerpt} ${input.article.content}`,
  );
  return {
    articles: rank(
      input.articles.filter(
        (item) =>
          item.id !== input.article.id &&
          item.status === "published" &&
          // Skip parts of the same series (those get their own list); stories without a series all qualify
          !(input.article.series && item.series === input.article.series),
      ),
      (item) => {
        const sharedTags = (item.tags ?? []).filter((tag) =>
          (input.article.tags ?? []).some((own) => norm(own) === norm(tag)),
        ).length;
        const ageDays = (Date.now() - Date.parse(item.publishedAt || "")) / 86_400_000;
        return (
          overlap(tokens, articleTokens(item)) * 2 +
          sharedTags * 4 +
          (item.category === input.article.category ? 1 : 0) +
          (item.subcategory && item.subcategory === input.article.subcategory ? 1 : 0) +
          (ageDays <= 45 ? 2 : 0)
        );
      },
      input.limit ?? 3,
    ),
    events: rank(
      nextOfEachEvent(input.events),
      (item) =>
        overlap(tokens, eventTokens(item)) +
        (articleText.includes(norm(item.locationName)) ? 3 : 0),
      2,
    ),
    listings: rank(
      input.listings,
      (item) =>
        overlap(tokens, listingTokens(item)) + (articleText.includes(norm(item.name)) ? 4 : 0),
      2,
    ),
  };
}

export function relatedForListing(input: {
  listing: Listing;
  articles: Article[];
  events: EventItem[];
  listings: Listing[];
}) {
  const tokens = listingTokens(input.listing);
  return {
    articles: rank(
      input.articles.filter((item) => item.status === "published"),
      (item) => {
        const text = norm(`${item.title} ${item.excerpt} ${item.content}`);
        return (
          overlap(tokens, articleTokens(item)) +
          (text.includes(norm(input.listing.name)) ? 5 : 0) +
          ((item.tags ?? []).map(norm).includes(norm(input.listing.area)) ? 3 : 0)
        );
      },
      3,
    ),
    events: rank(
      nextOfEachEvent(input.events),
      (item) =>
        overlap(tokens, eventTokens(item)) +
        (norm(item.locationName).includes(norm(input.listing.name)) ? 5 : 0) +
        (norm(item.address).includes(norm(input.listing.area)) ? 2 : 0),
      3,
    ),
    listings: rank(
      input.listings.filter((item) => item.id !== input.listing.id),
      (item) =>
        overlap(tokens, listingTokens(item)) +
        (item.category === input.listing.category ? 3 : 0) +
        (item.area === input.listing.area ? 2 : 0),
      3,
    ),
  };
}

export function relatedForEvent(input: {
  event: EventItem;
  events: EventItem[];
  listings: Listing[];
}) {
  const tokens = eventTokens(input.event);
  return {
    events: rank(
      input.events.filter((item) => item.id !== input.event.id && isUpcomingEvent(item)),
      (item) =>
        overlap(tokens, eventTokens(item)) +
        (item.category === input.event.category ? 3 : 0) +
        (item.locationName === input.event.locationName ? 3 : 0),
      3,
    ),
    listings: rank(
      input.listings,
      (item) =>
        overlap(tokens, listingTokens(item)) +
        (norm(input.event.locationName).includes(norm(item.name)) ? 6 : 0),
      1,
    ),
  };
}

export function relatedArticlePath(article: Article) {
  return articlePath(article);
}
