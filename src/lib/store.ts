import { useSyncExternalStore } from "react";
import type {
  AdPlacement,
  Article,
  EventItem,
  EditorialCollection,
  Listing,
  MediaAsset,
  Offer,
  Submission,
} from "@/types";

// Backend integration point: replace this in-memory + localStorage layer
// with calls to your real API (Supabase, REST, etc.).

interface Store {
  articles: Article[];
  events: EventItem[];
  listings: Listing[];
  offers: Offer[];
  submissions: Submission[];
  ads: AdPlacement[];
  media: MediaAsset[];
  collections: EditorialCollection[];
  newsletter: string[];
}

export type AppStore = Store;

const STORAGE_KEY = "hunow:store:v5";
// Older copies could hold private records, so they are removed from every device that has one
const OLD_STORAGE_KEYS = ["hunow:store:v1", "hunow:store:v2", "hunow:store:v3", "hunow:store:v4"];

const initial: Store = {
  articles: [],
  events: [],
  listings: [],
  offers: [],
  submissions: [],
  ads: [],
  media: [],
  collections: [],
  newsletter: [],
};

let state: Store = (() => {
  if (typeof window === "undefined") return initial;
  try {
    for (const key of OLD_STORAGE_KEYS) localStorage.removeItem(key);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return initial;
    return { ...initial, ...(JSON.parse(raw) as Partial<Store>) } as Store;
  } catch {
    return initial;
  }
})();

const listeners = new Set<() => void>();
let hydratedFromDatabase = false;
let loadedAsAdmin = false;
let askedForAdmin = false;
let hydratePromise: Promise<void> | undefined;
const pendingHydrationUpdaters: Array<(s: Store) => Store> = [];
let dbSaveTimer: ReturnType<typeof setTimeout> | null = null;

function persist() {
  if (typeof window === "undefined") return;
  try {
    // Administrators' data stays in memory; only the public view is kept on the device
    if (loadedAsAdmin) return;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...state, newsletter: [], submissions: [], media: [] }),
    );
  } catch {
    /* ignore quota */
  }
}

let hydrationScheduled = false;
/** Admin loads at once; public pages wait until the page has loaded and the browser is idle,
 * so the full content download never competes with the page's own photos on phones. */
function scheduleHydration() {
  if (typeof window === "undefined" || hydratedFromDatabase) return;
  if (window.location.pathname.startsWith("/admin") || hydratePromise) {
    void hydrateFromDatabase();
    return;
  }
  if (hydrationScheduled) return;
  hydrationScheduled = true;
  const start = () => {
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    if (idle) idle(() => void hydrateFromDatabase(), { timeout: 4000 });
    else setTimeout(() => void hydrateFromDatabase(), 1500);
  };
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}

function emit() {
  for (const l of listeners) l();
}

async function hydrateFromDatabase() {
  if (typeof window === "undefined" || hydratedFromDatabase) return;
  if (!hydratePromise) {
    hydratePromise = import("./store.functions")
      .then(({ getClientStore }) => getClientStore())
      .then(({ isAdmin, store: remoteState }) => {
        loadedAsAdmin = isAdmin;
        // Empty production databases stay empty until real content is added.
        const hasContent =
          remoteState.articles.length > 0 ||
          remoteState.events.length > 0 ||
          remoteState.listings.length > 0;
        const effective = hasContent ? remoteState : initial;
        const hadPending = pendingHydrationUpdaters.length > 0;
        state = pendingHydrationUpdaters.reduce((next, updater) => updater(next), effective);
        pendingHydrationUpdaters.length = 0;
        hydratedFromDatabase = true;
        // Only persist if we got real data, to avoid caching empty state
        if (hasContent) persist();
        emit();
        // If there were pre-hydration state changes (e.g. an image upload that
        // completed before the DB fetch), save the merged result to the DB now.
        if (hadPending) persistToDatabase();
      })
      .catch((error) => {
        console.error("Unable to load database-backed store", error);
      });
  }
  await hydratePromise;
}

function persistToDatabase() {
  // Wiping the entire database from a client-side store snapshot is disabled for safety.
  // The system uses targeted server actions (e.g. upsertArticle, deleteArticle) to manage data.
}

export function getState(): Store {
  return state;
}

export function setState(updater: (s: Store) => Store, options: { persist?: boolean } = {}) {
  if (typeof window !== "undefined" && !hydratedFromDatabase) {
    pendingHydrationUpdaters.push(updater);
  }
  state = updater(state);
  persist();
  if (options.persist !== false) persistToDatabase();
  emit();
}

export function resetStore() {
  state = initial;
  persist();
  persistToDatabase();
  emit();
}

function subscribe(l: () => void) {
  // Someone who signed in after the public view loaded needs the full one in the admin area
  if (
    hydratedFromDatabase &&
    !loadedAsAdmin &&
    !askedForAdmin &&
    window.location.pathname.startsWith("/admin")
  ) {
    askedForAdmin = true;
    hydratedFromDatabase = false;
    hydratePromise = undefined;
  }
  scheduleHydration();
  listeners.add(l);
  return () => listeners.delete(l);
}

const noSubscribe = () => () => {};
/** Like useStore, but only downloads the site's data once `enabled` is true (e.g. search opened). */
export function useStoreWhen<T>(selector: (s: Store) => T, enabled: boolean): T {
  return useSyncExternalStore(
    enabled ? subscribe : noSubscribe,
    () => selector(enabled ? state : initial),
    () => selector(initial),
  );
}

export function useStore<T>(selector: (s: Store) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => selector(state),
    () => selector(initial),
  );
}

// Helpers
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

export const uid = () => crypto.randomUUID();
