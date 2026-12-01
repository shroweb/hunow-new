import type { EventItem } from "@/types";
import { slugify, formatEventTitle } from "./dedupe.server";
import {
  categoriseEvent,
  decodeEntities,
  describeEvent,
  parseDateRange,
  parsePerformances,
  stripTags,
  to24h,
} from "./event-parse";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/** Marks records written by this importer so later runs may refresh the facts on them. */
const IMPORT_VERSION = 2;

async function getHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

async function mapInBatches<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  }
  return out;
}

export async function fetchConnexinLiveEvents(): Promise<EventItem[]> {
  const base = "https://connexinlivehull.com";
  const html = await getHtml(`${base}/whats-on/`);
  if (!html) return [];

  const cards = [
    ...html.matchAll(
      /<a href="(\/whats-on\/[^"]+)" class="event">[\s\S]*?data-original="([^"]+)"[\s\S]*?<div class="event-name">\s*<p>\s*([\s\S]*?)<\/p>\s*<span class="date">\s*([\s\S]*?)<\/span>/g,
    ),
  ];

  const events = await mapInBatches(cards, 6, async (card): Promise<EventItem | null> => {
    const [, path, thumb, rawTitle, rawDate] = card;
    const listed = parseDateRange(stripTags(rawDate));
    if (!listed) return null;

    const title = formatEventTitle(stripTags(rawTitle));
    const detail = (await getHtml(`${base}${path}`)) ?? "";
    const performances = parsePerformances(detail).filter(
      (p) => p.date >= listed.startDate && p.date <= (listed.endDate ?? listed.startDate),
    );
    const startTime = performances.find((p) => p.date === listed.startDate)?.time ?? "";
    const doors = detail.match(/Doors:\s*(\d{1,2}:\d{2})/i)?.[1];
    const showStarts = detail.match(/Show Starts:\s*(\d{1,2}:\d{2})/i)?.[1];
    const end = detail.match(/Approx\. End:\s*(\d{1,2}:\d{2})/i)?.[1];
    const largeImage = detail.match(/<img src="(\/images\/lg_[^"]+)"/)?.[1];

    return {
      id: `connexin-${slugify(title)}-${listed.startDate}`,
      title,
      slug: slugify(`connexin-${title}-${listed.startDate}`),
      description: describeEvent({
        title,
        venue: "Connexin Live",
        ...listed,
        startTime: showStarts ?? startTime,
        doors,
        end,
        performances: performances.length,
      }),
      category: categoriseEvent(title, "Music"),
      area: "City Centre",
      ...listed,
      startTime: startTime || showStarts || "",
      locationName: "Connexin Live Hull",
      address: "Myton Street, Hull, HU1 2PS",
      coordinates: { lat: 53.7423, lng: -0.3421 },
      price: "See official ticketing",
      isFree: false,
      ticketUrl: `${base}${path}`,
      featuredImage: `${base}${largeImage ?? thumb}`,
      status: "published",
      isFeatured: false,
      isSponsored: false,
      importVersion: IMPORT_VERSION,
    };
  });
  return events.filter((e): e is EventItem => e !== null);
}

// Order matters: "Musicals" must be tested before "Music".
const THEATRE_GENRES: [RegExp, string][] = [
  [/comedy|stand/i, "Comedy"],
  [/famil|child|panto/i, "Family"],
  [/musical|drama|play|dance|ballet|opera|theatre/i, "Theatre"],
  [/music|concert|classical|orchestra|tribute|band|organ/i, "Music"],
  [/tour|conference|talk|community|culture/i, "Community"],
];

/** The listing thumbnail is 427px wide; the same image service will serve a usable size. */
function largerTheatreImage(url: string): string {
  try {
    const at = url.lastIndexOf("/") + 1;
    const spec = JSON.parse(Buffer.from(url.slice(at), "base64").toString("utf8"));
    spec.edits.resize = { ...spec.edits.resize, width: "960", height: "540" };
    return url.slice(0, at) + Buffer.from(JSON.stringify(spec)).toString("base64");
  } catch {
    return url;
  }
}

export async function fetchHullTheatresEvents(): Promise<EventItem[]> {
  const base = "https://www.hulltheatres.co.uk";
  const cardRegex =
    /<div class="uk-card-media-top">[\s\S]*?<a href="([^"]+)" title="([^"]+)">[\s\S]*?<img [^>]*src="([^"]+)"[\s\S]*?<div class="uk-position-top-left[^"]*">\s*([\s\S]*?)\s*<\/div>[\s\S]*?<span class="[^"]*uk-badge[^"]*">([\s\S]*?)<\/span>/g;

  const cards: RegExpMatchArray[] = [];
  const seen = new Set<string>();
  for (let page = 1; page <= 12; page++) {
    const html = await getHtml(`${base}/events?page=${page}`);
    const found = html ? [...html.matchAll(cardRegex)].filter((c) => !seen.has(c[1])) : [];
    if (!found.length) break;
    found.forEach((c) => seen.add(c[1]));
    cards.push(...found);
  }

  const events = await mapInBatches(cards, 6, async (card): Promise<EventItem | null> => {
    const [, rawUrl, rawTitle, image, rawDate, rawVenue] = card;
    const listed = parseDateRange(stripTags(rawDate));
    if (!listed) return null;

    const url = rawUrl.startsWith("http") ? rawUrl : `${base}${rawUrl}`;
    const isCityHall = stripTags(rawVenue).toLowerCase().includes("city hall");
    const venue = isCityHall ? "Hull City Hall" : "Hull New Theatre";
    const title = formatEventTitle(decodeEntities(rawTitle).trim());

    const detail = (await getHtml(url)) ?? "";
    const genre = stripTags(detail.match(/>\s*Genre\s*<\/div>\s*<div[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? "");
    const times = [...detail.matchAll(/aria-label="Book tickets for [^"]*? at (\d{1,2}:\d{2} [AP]M)"/g)].map((m) =>
      to24h(m[1]),
    );
    const price = detail.match(/Prices from\s*<h3[^>]*>\s*(£[\d.]+)/)?.[1];
    const byGenre = THEATRE_GENRES.find(([pattern]) => pattern.test(genre))?.[1];
    const isFree = price === "£0.00";
    const titled = categoriseEvent(title, "");

    return {
      id: `hulltheatres-${slugify(title)}-${listed.startDate}`,
      title,
      slug: slugify(`${venue}-${title}-${listed.startDate}`),
      description: describeEvent({
        title,
        venue,
        ...listed,
        startTime: times[0],
        performances: times.length,
        price: isFree ? undefined : price,
      }),
      category: titled || byGenre || "Theatre",
      area: "City Centre",
      ...listed,
      startTime: times[0] ?? "",
      locationName: venue,
      address: isCityHall
        ? "Queen Victoria Square, Carr Lane, Hull, HU1 3RQ"
        : "Kingston Square, Hull, HU1 3HF",
      coordinates: isCityHall ? { lat: 53.7437, lng: -0.3392 } : { lat: 53.7472, lng: -0.3398 },
      price: isFree ? "Free" : price ? `From ${price}` : "See official ticketing",
      isFree,
      ticketUrl: url,
      featuredImage: largerTheatreImage(decodeEntities(image)),
      status: "published",
      isFeatured: false,
      isSponsored: false,
      importVersion: IMPORT_VERSION,
    };
  });
  return events.filter((e): e is EventItem => e !== null);
}
