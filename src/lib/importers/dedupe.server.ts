import type { Pool } from "pg";
import type { EventItem, Listing } from "@/types";

export function normalizeString(str: string): string {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove accents
    .replace(/[^a-z0-9\s]/g, " ")   // replace punctuation with space
    .replace(/\s+/g, " ")            // collapse whitespace
    .trim();
}

export function normalizePostcode(pc: string): string {
  return (pc || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function slugify(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

const MINOR_WORDS = new Set([
  "a", "an", "the", "and", "but", "or", "for", "nor", "on", "at", "to",
  "from", "by", "with", "in", "of", "vs", "v", "via", "featuring"
]);

const SPECIAL_CASES = new Map([
  ["fc", "FC"],
  ["kr", "KR"],
  ["uk", "UK"],
  ["kc", "KC"],
  ["mkm", "MKM"],
  ["dj", "DJ"],
  ["vip", "VIP"],
  ["cbeebies", "CBeebies"],
  ["bbc", "BBC"],
  ["fsa", "FSA"],
  ["qa", "Q&A"],
  ["q&a", "Q&A"],
  ["lol", "LOL"],
  ["ub40", "UB40"],
  ["5k", "5k"],
  ["10k", "10k"],
  ["live", "Live"],
  ["pg", "PG"],
  ["mcguinness", "McGuinness"],
  ["mccausland", "McCausland"],
  ["mccartney", "McCartney"],
  ["ii", "II"],
  ["iii", "III"],
  ["iv", "IV"],
]);

/**
 * Normalizes event titles: converts shouting ALL-CAPS titles into polished Title Case
 * while preserving standard acronyms (e.g. CBeebies, FC, KR, UB40).
 */
export function formatEventTitle(title: string): string {
  if (!title) return "";
  const trimmed = title.trim().replace(/\s+/g, " ");
  const letters = trimmed.replace(/[^a-zA-Z]/g, "");
  if (letters.length === 0) return trimmed;

  const upperCount = (letters.match(/[A-Z]/g) || []).length;
  const isAllCaps = upperCount / letters.length > 0.70 && letters.length > 3;

  if (!isAllCaps) {
    return trimmed;
  }

  const words = trimmed.split(" ");
  return words.map((word, i) => {
    const prevWord = i > 0 ? words[i - 1] : "";
    const isStartOfClause =
      i === 0 || prevWord.endsWith(":") || prevWord.endsWith("-") || prevWord.endsWith("—");

    const match = word.match(/^([^a-zA-Z0-9]*)(.*?)([^a-zA-Z0-9]*)$/);
    if (!match) return word;
    const [, pre, core, post] = match;
    const lower = core.toLowerCase();

    if (SPECIAL_CASES.has(lower)) {
      return pre + SPECIAL_CASES.get(lower) + post;
    }

    // "TRIAL TONIGHT V - ..." is the numeral five, not "versus"
    if (lower === "v" && (!words[i + 1] || /^[-–—:]/.test(words[i + 1]))) return word;

    if (!isStartOfClause && MINOR_WORDS.has(lower)) {
      return pre + lower + post;
    }

    if (core.includes("-")) {
      const parts = core.split("-").map((p) => {
        const pLower = p.toLowerCase();
        if (SPECIAL_CASES.has(pLower)) return SPECIAL_CASES.get(pLower);
        return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
      });
      return pre + parts.join("-") + post;
    }

    if (core.includes("'") || core.includes("\u2019")) {
      const sep = core.includes("'") ? "'" : "\u2019";
      const parts = core.split(sep);
      return (
        pre +
        parts[0].charAt(0).toUpperCase() +
        parts[0].slice(1).toLowerCase() +
        sep +
        parts.slice(1).map((p) => p.toLowerCase()).join(sep) +
        post
      );
    }

    return pre + core.charAt(0).toUpperCase() + core.slice(1).toLowerCase() + post;
  }).join(" ");
}

/**
 * Check if an event was previously deleted by an admin.
 */
export async function isEventDeleted(
  pool: Pool,
  event: { id?: string; title: string; startDate: string; slug?: string; ticketUrl?: string },
): Promise<boolean> {
  try {
    // 1. Check exact id
    if (event.id) {
      const res = await pool.query("SELECT 1 FROM deleted_events WHERE id = $1 LIMIT 1", [event.id]);
      if (res.rowCount && res.rowCount > 0) return true;
    }
    // 2. Check exact slug
    if (event.slug) {
      const res = await pool.query("SELECT 1 FROM deleted_events WHERE slug = $1 LIMIT 1", [event.slug]);
      if (res.rowCount && res.rowCount > 0) return true;
    }
    // 3. Check ticketUrl
    if (event.ticketUrl && event.ticketUrl.length > 5) {
      const res = await pool.query("SELECT 1 FROM deleted_events WHERE ticket_url = $1 LIMIT 1", [event.ticketUrl]);
      if (res.rowCount && res.rowCount > 0) return true;
    }
    // 4. Check startDate & normalized title match
    if (event.startDate && event.title) {
      const res = await pool.query<{ title: string }>(
        "SELECT title FROM deleted_events WHERE start_date = $1",
        [event.startDate],
      );
      const norm = normalizeString(event.title);
      for (const row of res.rows) {
        const deletedNorm = normalizeString(row.title);
        if (
          deletedNorm === norm ||
          (deletedNorm.length > 5 && norm.includes(deletedNorm)) ||
          (norm.length > 5 && deletedNorm.includes(norm))
        ) {
          return true;
        }
      }
    }
  } catch (err) {
    console.warn("isEventDeleted check warning:", err);
  }
  return false;
}

export async function findExistingEvent(
  pool: Pool,
  event: {
    title: string;
    startDate: string;
    locationName?: string;
    slug?: string;
    ticketUrl?: string;
    importVersion?: number;
  },
): Promise<EventItem | null> {
  const normTitle = normalizeString(event.title);

  // 1. Direct slug match if provided
  if (event.slug) {
    const res = await pool.query<{ id: string; data: EventItem }>(
      "SELECT id, data FROM events WHERE data->>'slug' = $1 LIMIT 1",
      [event.slug],
    );
    if (res.rowCount && res.rowCount > 0) return res.rows[0].data;
  }

  // 2. Exact match on ticketUrl if provided
  if (event.ticketUrl && event.ticketUrl.length > 10) {
    const res = await pool.query<{ id: string; data: EventItem }>(
      // A venue listing has one address per show, so a new date means it moved. Weekly events
      // such as parkrun reuse one address, and there the date has to match as well.
      `SELECT id, data FROM events
        WHERE data->>'ticketUrl' = $1 AND ($2 OR data->>'startDate' = $3) LIMIT 1`,
      [event.ticketUrl, Boolean(event.importVersion), event.startDate],
    );
    if (res.rowCount && res.rowCount > 0) return res.rows[0].data;
  }

  // 3. Exact match on startDate
  const dateRes = await pool.query<{ id: string; data: EventItem }>(
    "SELECT id, data FROM events WHERE data->>'startDate' = $1",
    [event.startDate],
  );

  for (const row of dateRes.rows) {
    const existingTitle = normalizeString(row.data.title);
    // Exact or substring match (e.g. "Michael Ball 2026" vs "Michael Ball")
    if (
      existingTitle === normTitle ||
      (existingTitle.length > 5 && normTitle.includes(existingTitle)) ||
      (normTitle.length > 5 && existingTitle.includes(normTitle))
    ) {
      return row.data;
    }
  }

  return null;
}

/**
 * Keeps an imported event in step with its venue. Dates and times always follow the venue.
 * Editorial fields are only replaced once, when a record from the old importer is upgraded,
 * so anything an editor changes afterwards is left alone.
 */
export function applyVenueFacts(merged: EventItem, existing: EventItem, fresh: EventItem): boolean {
  const before = JSON.stringify(merged);
  const firstUpgrade = (existing.importVersion ?? 0) < (fresh.importVersion ?? 0);

  merged.startDate = fresh.startDate;
  if (fresh.endDate) merged.endDate = fresh.endDate;
  else delete merged.endDate;
  if (fresh.startTime || firstUpgrade) merged.startTime = fresh.startTime;
  // The venue replaced its artwork, so the old file has gone
  const host = (url?: string) => (url?.startsWith("http") ? new URL(url).hostname : "");
  if (fresh.featuredImage && (!merged.featuredImage || host(merged.featuredImage) === host(fresh.featuredImage))) {
    merged.featuredImage = fresh.featuredImage;
  }

  if (firstUpgrade) {
    const isBoilerplate = /^(Catch|Experience) .* live on stage/.test(existing.description ?? "");
    if (isBoilerplate || !existing.description) merged.description = fresh.description;
    merged.title = fresh.title;
    merged.category = fresh.category;
    merged.price = fresh.price;
    merged.isFeatured = false;
    merged.importVersion = fresh.importVersion;
  }
  if (firstUpgrade || merged.startDate !== existing.startDate) merged.slug = fresh.slug;
  // A rescheduled event that had been archived is upcoming again
  const today = new Date().toISOString().slice(0, 10);
  if (merged.status === "archived" && (merged.endDate || merged.startDate) >= today) merged.status = "published";
  if (!firstUpgrade && merged.startDate !== existing.startDate && /^.* is at .*\n\n/.test(merged.description ?? "")) {
    merged.description = fresh.description;
  }
  return JSON.stringify(merged) !== before;
}

export async function upsertEventDeduplicated(
  pool: Pool,
  rawEvent: EventItem,
): Promise<"created" | "updated" | "skipped"> {
  const cleanTitle = formatEventTitle(rawEvent.title);
  let cleanDesc = rawEvent.description || "";
  if (rawEvent.title !== cleanTitle && cleanDesc.includes(rawEvent.title)) {
    cleanDesc = cleanDesc.replaceAll(rawEvent.title, cleanTitle);
  }
  const event: EventItem = {
    ...rawEvent,
    title: cleanTitle,
    description: cleanDesc,
  };

  // 0. Check if user explicitly deleted this event previously
  const wasDeleted = await isEventDeleted(pool, event);
  if (wasDeleted) {
    return "skipped";
  }

  const existing = await findExistingEvent(pool, event);

  if (existing) {
    let changed = false;
    const merged = { ...existing };

    // Update title if existing has shouting all caps
    if (merged.title !== cleanTitle) {
      merged.title = cleanTitle;
      changed = true;
    }
    if (merged.description && rawEvent.title !== cleanTitle && merged.description.includes(rawEvent.title)) {
      merged.description = merged.description.replaceAll(rawEvent.title, cleanTitle);
      changed = true;
    }

    // Enrich missing fields from the new scrape
    if ((!merged.ticketUrl || merged.ticketUrl.length === 0) && event.ticketUrl) {
      merged.ticketUrl = event.ticketUrl;
      changed = true;
    }
    if ((!merged.featuredImage || merged.featuredImage.includes("placeholder")) && event.featuredImage) {
      merged.featuredImage = event.featuredImage;
      changed = true;
    }
    if ((!merged.description || merged.description.length < 20) && event.description && event.description.length > 20) {
      merged.description = event.description;
      changed = true;
    }
    if (!merged.coordinates && event.coordinates) {
      merged.coordinates = event.coordinates;
      changed = true;
    }

    if (event.importVersion && applyVenueFacts(merged, existing, event)) {
      changed = true;
      if (merged.slug !== existing.slug) {
        const clash = await pool.query(
          "SELECT 1 FROM events WHERE slug = $1 AND id <> $2 LIMIT 1",
          [merged.slug, existing.id],
        );
        if (clash.rowCount) merged.slug = existing.slug;
        else {
          await pool.query(
            `INSERT INTO redirects (id, from_path, to_path, permanent) VALUES ($1, $2, $3, true)
             ON CONFLICT (from_path) DO UPDATE SET to_path = EXCLUDED.to_path`,
            [`event-${existing.id}-${existing.slug}`.slice(0, 180), `/events/${existing.slug}`, `/events/${merged.slug}`],
          );
        }
      }
    }

    if (changed) {
      await pool.query("UPDATE events SET data = $1 WHERE id = $2", [
        JSON.stringify(merged),
        existing.id,
      ]);
      return "updated";
    }
    return "skipped";
  }

  // Ensure unique slug
  let slug = event.slug || slugify(`${event.title}-${event.startDate}`);
  const slugCheck = await pool.query("SELECT 1 FROM events WHERE data->>'slug' = $1 LIMIT 1", [slug]);
  if (slugCheck.rowCount && slugCheck.rowCount > 0) {
    slug = `${slug}-${Math.floor(Math.random() * 1000)}`;
  }
  const cleanEvent = { ...event, slug };

  await pool.query(
    "INSERT INTO events (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
    [cleanEvent.id, JSON.stringify(cleanEvent)],
  );
  return "created";
}

/**
 * Check if a place/listing already exists by FHRSID or (name + postcode).
 */
export async function findExistingListing(
  pool: Pool,
  listing: { name: string; postcode?: string; slug?: string; id?: string },
): Promise<Listing | null> {
  // 1. Check direct ID
  if (listing.id) {
    const res = await pool.query<{ id: string; data: Listing }>(
      "SELECT id, data FROM listings WHERE id = $1 LIMIT 1",
      [listing.id],
    );
    if (res.rowCount && res.rowCount > 0) return res.rows[0].data;
  }

  // 2. Check direct slug
  if (listing.slug) {
    const res = await pool.query<{ id: string; data: Listing }>(
      "SELECT id, data FROM listings WHERE data->>'slug' = $1 LIMIT 1",
      [listing.slug],
    );
    if (res.rowCount && res.rowCount > 0) return res.rows[0].data;
  }

  // 3. Check fuzzy name and postcode match
  const normName = normalizeString(listing.name);
  const normPc = normalizePostcode(listing.postcode || "");

  if (normName.length > 2) {
    const nameMatches = await pool.query<{ id: string; data: Listing }>(
      "SELECT id, data FROM listings WHERE LOWER(data->>'name') LIKE $1",
      [`%${normName.slice(0, 12)}%`],
    );

    for (const row of nameMatches.rows) {
      const existingName = normalizeString(row.data.name);
      const existingPc = normalizePostcode(row.data.address || "");
      if (existingName === normName) {
        // If postcodes match or either is missing, it is a duplicate
        if (!normPc || !existingPc || normPc === existingPc || existingPc.includes(normPc) || normPc.includes(existingPc)) {
          return row.data;
        }
      }
    }
  }

  return null;
}

export async function upsertListingDeduplicated(
  pool: Pool,
  listing: Listing,
): Promise<"created" | "updated" | "skipped"> {
  const existing = await findExistingListing(pool, {
    name: listing.name,
    postcode: listing.address,
    slug: listing.slug,
    id: listing.id,
  });

  if (existing) {
    let changed = false;
    const merged = { ...existing };

    // Update coordinates if existing lacked them
    if (!merged.coordinates && listing.coordinates) {
      merged.coordinates = listing.coordinates;
      changed = true;
    }
    // Update address if more complete
    if ((!merged.address || merged.address.length < (listing.address?.length || 0)) && listing.address) {
      merged.address = listing.address;
      changed = true;
    }

    if (changed) {
      await pool.query("UPDATE listings SET data = $1 WHERE id = $2", [
        JSON.stringify(merged),
        existing.id,
      ]);
      return "updated";
    }
    return "skipped";
  }

  // Ensure unique slug
  let slug = listing.slug || slugify(listing.name);
  const slugCheck = await pool.query("SELECT 1 FROM listings WHERE data->>'slug' = $1 LIMIT 1", [slug]);
  if (slugCheck.rowCount && slugCheck.rowCount > 0) {
    slug = `${slug}-${Math.floor(Math.random() * 1000)}`;
  }
  const cleanListing = { ...listing, slug };

  await pool.query(
    "INSERT INTO listings (id, data) VALUES ($1, $2) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data",
    [cleanListing.id, JSON.stringify(cleanListing)],
  );
  return "created";
}
