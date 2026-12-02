import type { EventItem } from "@/types";
import { slugify, formatEventTitle } from "./dedupe.server";
import { categoriseEvent, decodeEntities, describeEvent, rangeWithoutYear, stripTags } from "./event-parse";

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const IMPORT_VERSION = 2;

async function getText(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000) });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

const londonToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });

function base(fields: {
  id: string;
  title: string;
  venue: string;
  address: string;
  area: string;
  coordinates: { lat: number; lng: number };
  startDate: string;
  endDate?: string;
  startTime?: string;
  category: string;
  price?: string;
  url: string;
  image: string;
}): EventItem {
  // Buttons say "Buy now" or "Tickets here"; only a price or "free" is worth showing
  const free = /\bfree\b/i.test(fields.price ?? "");
  const price = fields.price?.match(/£\s?\d+(?:\.\d{2})?(?:\s*(?:adv(?:ance)?|otd|on the door))?/i)?.[0];
  return {
    id: fields.id,
    title: fields.title,
    slug: slugify(`${fields.venue}-${fields.title}-${fields.startDate}`),
    description: describeEvent({
      title: fields.title,
      venue: fields.venue,
      startDate: fields.startDate,
      endDate: fields.endDate,
      startTime: fields.startTime,
      price: free ? undefined : price?.match(/£\s?[\d.]+/)?.[0],
    }),
    category: fields.category,
    area: fields.area,
    startDate: fields.startDate,
    ...(fields.endDate ? { endDate: fields.endDate } : {}),
    startTime: fields.startTime ?? "",
    locationName: fields.venue,
    address: fields.address,
    coordinates: fields.coordinates,
    price: free ? "Free" : price ? price.replace(/\badv\b/i, "advance").replace(/\botd\b/i, "on the door") : "See venue",
    isFree: free,
    ticketUrl: fields.url,
    featuredImage: fields.image,
    status: "published",
    isFeatured: false,
    isSponsored: false,
    importVersion: IMPORT_VERSION,
  };
}

/** At a gig venue nearly everything is music; a band called "Feral Family" is not a family show. */
function musicVenueCategory(title: string): string {
  if (/\bdjs?\b|club night/i.test(title)) return "Nightlife";
  const general = categoriseEvent(title, "Music");
  if (general === "Comedy" || general === "Sport") return general;
  return "Music";
}

/** The Polar Bear publishes its listings through its website builder's public JSON view. */
export async function fetchPolarBearEvents(): Promise<EventItem[]> {
  const raw = await getText("https://www.polarbearmusicclub.co.uk/whatson?format=json");
  if (!raw) return [];
  let items: any[] = [];
  try {
    items = JSON.parse(raw).upcoming ?? [];
  } catch {
    return [];
  }
  return items.flatMap((item) => {
    if (!item?.startDate || !item?.title || !item?.fullUrl) return [];
    const start = new Date(item.startDate);
    const startDate = start.toLocaleDateString("en-CA", { timeZone: "Europe/London" });
    const startTime = start.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
    const title = formatEventTitle(decodeEntities(String(item.title)).trim());
    const excerpt = stripTags(String(item.excerpt ?? ""));
    return [
      base({
        id: `polarbear-${slugify(item.urlId || item.fullUrl)}`,
        title,
        venue: "Polar Bear Music Club",
        address: "229 Spring Bank, Hull HU3 1LR",
        area: "The Avenues",
        coordinates: { lat: 53.7524, lng: -0.3561 },
        startDate,
        startTime,
        category: musicVenueCategory(title),
        price: /free entry|free entrance|\bfree\b/i.test(excerpt) ? "Free" : undefined,
        url: `https://www.polarbearmusicclub.co.uk${item.fullUrl}`,
        image: item.assetUrl || "",
      }),
    ];
  });
}

/** The Adelphi's listings page marks each gig up with schema.org Event microdata. */
export async function fetchAdelphiEvents(): Promise<EventItem[]> {
  const html = await getText("https://www.theadelphi.com/events/");
  if (!html) return [];
  const upcoming = html.match(/<ul class="tour-dates current-dates">([\s\S]*?)<\/ul>/)?.[1] ?? "";
  const today = londonToday();
  return [...upcoming.matchAll(/<li class="group"[^>]*>([\s\S]*?)<\/li>/g)].flatMap(([, li]) => {
    const startDate = li.match(/itemprop="startDate" content="(\d{4}-\d{2}-\d{2})"/)?.[1];
    const url = li.match(/itemprop="url" href="([^"]+)"/)?.[1];
    const name = li.match(/itemprop="url"[^>]*>([\s\S]*?)<\/a>/)?.[1];
    // Weekly nights have no date of their own, and private parties are not open to the public
    if (!startDate || !url || !name || startDate < today || /private party|by invitation/i.test(li)) return [];
    const title = formatEventTitle(stripTags(name));
    const price = stripTags(li.match(/class="action-btn buy"[^>]*>([\s\S]*?)<\/a>/)?.[1] ?? "");
    return [
      base({
        id: `adelphi-${slugify(url.replace(/\/$/, "").split("/").pop() ?? title)}-${startDate}`,
        title,
        venue: "The New Adelphi Club",
        address: "89 De Grey Street, Hull HU5 2RU",
        area: "The Avenues",
        coordinates: { lat: 53.7607, lng: -0.3616 },
        startDate,
        category: musicVenueCategory(title),
        price: price || undefined,
        url,
        image: li.match(/<a href="([^"]+\.(?:jpe?g|png|webp))" class="ci-lightbox"/i)?.[1] ?? "",
      }),
    ];
  });
}

const HULL_TRUCK_CATEGORIES: Record<string, string> = {
  drama: "Theatre",
  music: "Music",
  comedy: "Comedy",
  christmas: "Family",
  family: "Family",
  dance: "Theatre",
  "films-screenings": "Arts",
};

/** Hull Truck's what's on page lists every show with its dates and venue. */
export async function fetchHullTruckEvents(): Promise<EventItem[]> {
  const html = await getText("https://www.hulltruck.co.uk/whats-on/");
  if (!html) return [];
  const today = londonToday();
  const seen = new Set<string>();
  const cards = html.matchAll(
    /<div class="card card--whats-on[\s\S]*?<a href="(\/whats-on\/([^/]+)\/[^"]+\/)">[\s\S]*?<img[^>]*src="([^"]+)"[\s\S]*?<h4 class="card-title[^>]*><a[^>]*>([\s\S]*?)<\/a><\/h4>\s*<div class="medium-text mt-1">([^<]*)<\/div>\s*<div[^>]*>\s*([^<]*?)\s*<\/div>/g,
  );
  const events: EventItem[] = [];
  for (const [, path, section, image, rawTitle, rawDates, rawVenue] of cards) {
    // Courses and workshops are not events to go and see
    if (section === "workshop" || seen.has(path)) continue;
    seen.add(path);
    const dates = rangeWithoutYear(decodeEntities(rawDates), today);
    if (!dates || (dates.endDate ?? dates.startDate) < today) continue;
    const title = formatEventTitle(decodeEntities(rawTitle).replace(/\s+/g, " ").trim());
    const venueText = decodeEntities(rawVenue).trim();
    // The line under the date is either the room, an address elsewhere, or access notes
    const elsewhere = /\bHU\d/.test(venueText) && !/hull truck/i.test(venueText);
    events.push(
      base({
        id: `hulltruck-${slugify(path.split("/").filter(Boolean).pop() ?? title)}`,
        title,
        venue: elsewhere ? venueText.split(",")[0] : "Hull Truck Theatre",
        address: elsewhere ? venueText : "50 Ferensway, Hull HU2 8LB",
        area: "City Centre",
        coordinates: elsewhere ? { lat: 53.7404, lng: -0.3302 } : { lat: 53.7455, lng: -0.3466 },
        ...dates,
        category: HULL_TRUCK_CATEGORIES[section] ?? categoriseEvent(title, "Theatre"),
        url: `https://www.hulltruck.co.uk${path}`,
        image: decodeEntities(image).replace(/\?.*$/, "?width=800&height=800&format=webp&quality=70"),
      }),
    );
  }
  return events;
}

export async function fetchGrassrootsEvents(): Promise<EventItem[]> {
  const lists = await Promise.all([
    fetchPolarBearEvents().catch(() => []),
    fetchAdelphiEvents().catch(() => []),
    fetchHullTruckEvents().catch(() => []),
  ]);
  return lists.flat();
}
