import { createServerFn } from "@tanstack/react-start";
import process from "node:process";
import { z } from "zod";

import type { AppStore } from "./store";

const storeSchema = z.custom<AppStore>((value) => {
  if (!value || typeof value !== "object") return false;
  const store = value as Partial<Record<keyof AppStore, unknown>>;
  return (
    Array.isArray(store.articles) &&
    Array.isArray(store.events) &&
    Array.isArray(store.listings) &&
    Array.isArray(store.offers) &&
    Array.isArray(store.submissions) &&
    Array.isArray(store.ads) &&
    Array.isArray(store.media) &&
    Array.isArray(store.collections) &&
    Array.isArray(store.newsletter) &&
    store.newsletter.every((email) => typeof email === "string")
  );
});

/** Only what any visitor may see. Subscribers, submissions, drafts and media never leave the server. */
function publicStore(store: AppStore): AppStore {
  const today = new Date().toISOString().slice(0, 10);
  return {
    articles: store.articles.filter((a) => a.status === "published"),
    events: store.events.filter((e) => e.status === "published" || e.status === "archived"),
    listings: store.listings,
    offers: store.offers.filter((o) => o.status === "active"),
    submissions: [],
    ads: store.ads
      .filter((a) => a.status === "active" && a.startDate <= today && a.endDate >= today)
      .map((a) => ({ ...a, impressions: 0, clicks: 0 })),
    media: [],
    collections: store.collections,
    newsletter: [],
  };
}

/** For page loaders. The result is written into the page, so it is always the public view. */
/** For page loaders. Story text is left out: listing pages only need cards, and it would
 *  otherwise add the whole site's text (hundreds of KB) to every page sent to phones. */
export const getStoreFromDatabase = createServerFn({ method: "GET" }).handler(async () => {
  const { getDatabaseStore } = await import("./db.server");
  const store = publicStore(await getDatabaseStore());
  return { ...store, articles: store.articles.map((a) => ({ ...a, content: "" })) };
});

/** For the browser store: administrators get everything, everyone else the public view. */
export const getClientStore = createServerFn({ method: "GET" }).handler(async () => {
  const { getDatabaseStore } = await import("./db.server");
  const { currentUser } = await import("./auth.server");
  const [store, user] = await Promise.all([getDatabaseStore(), currentUser().catch(() => null)]);
  const isAdmin = user?.role === "admin";
  return { isAdmin, store: isAdmin ? store : publicStore(store) };
});

export const saveStoreToDatabase = createServerFn({ method: "POST" })
  .inputValidator(storeSchema)
  .handler(async () => {
    throw new Error(
      "Full-store saves are disabled. Use targeted database writes instead.",
    );
  });
