import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

/** Unpublished work is for administrators only. */
async function isAdminRequest() {
  const { currentUser } = await import("./auth.server");
  const user = await currentUser().catch(() => null);
  return user?.role === "admin";
}

async function isAdminRequestFor(status?: string) {
  return status !== undefined && status !== "published" && (await isAdminRequest());
}

export const fetchArticleBySlug = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    const { getArticleBySlug } = await import("./db.server");
    const article = await getArticleBySlug(data.slug);
    if (!article || article.status === "published" || (await isAdminRequest())) return article;
    return undefined;
  });

export const fetchEventBySlug = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    const { getEventBySlug } = await import("./db.server");
    const event = await getEventBySlug(data.slug);
    if (!event) return null;
    if (!["published", "archived"].includes(event.status) && !(await isAdminRequest())) return null;
    const { decodeEntities } = await import("./importers/event-parse");
    return { ...event, title: decodeEntities(event.title) };
  });

export const fetchListingBySlug = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string() }))
  .handler(async ({ data }) => {
    const { getListingBySlug } = await import("./db.server");
    return getListingBySlug(data.slug);
  });

export const fetchPagedListings = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      category: z.string().optional(),
      area: z.string().optional(),
      q: z.string().optional(),
      page: z.number().optional(),
      limit: z.number().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getPagedListings } = await import("./db.server");
    return getPagedListings(data);
  });

export const fetchPagedEvents = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      category: z.string().optional(),
      freeOnly: z.boolean().optional(),
      when: z.enum(["today", "weekend", "all"]).optional(),
      q: z.string().optional(),
      page: z.number().optional(),
      limit: z.number().optional(),
      status: z.string().optional(),
      sort: z.enum(["soonest", "latest", "az"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getPagedEvents } = await import("./db.server");
    const status = (await isAdminRequestFor(data.status)) ? data.status : "published";
    return getPagedEvents({ ...data, status });
  });

export const fetchPagedArticles = createServerFn({ method: "POST" })
  .inputValidator(
    z.object({
      category: z.string().optional(),
      page: z.number().optional(),
      limit: z.number().int().min(1).max(50).optional(),
      offset: z.number().int().min(0).optional(),
      status: z.string().optional(),
      sort: z.enum(["newest", "oldest", "az"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getPagedArticles } = await import("./db.server");
    const status = (await isAdminRequestFor(data.status)) ? data.status : "published";
    return getPagedArticles({ ...data, status });
  });

export const fetchRelatedForListing = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      listingId: z.string(),
      category: z.string(),
      area: z.string(),
      name: z.string(),
      slug: z.string().min(1),
      relatedArticleIds: z.array(z.string().min(1)).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRelatedForListing } = await import("./db.server");
    return getRelatedForListing(data);
  });

export const fetchRelatedForEvent = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      eventId: z.string(),
      category: z.string(),
      locationName: z.string(),
      address: z.string(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRelatedForEvent } = await import("./db.server");
    return getRelatedForEvent(data.eventId, data.category, data.locationName, data.address);
  });

export const fetchRelatedForArticle = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      articleId: z.string(),
      category: z.string(),
      subcategory: z.string(),
      title: z.string(),
    }),
  )
  .handler(async ({ data }) => {
    const { getRelatedForArticle } = await import("./db.server");
    return getRelatedForArticle(data.articleId, data.category, data.subcategory, data.title);
  });

export const fetchOfferById = createServerFn({ method: "GET" })
  .inputValidator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const { getOfferById } = await import("./db.server");
    return getOfferById(data.id);
  });

export const fetchListingUpdates = createServerFn({ method: "GET" })
  .inputValidator(z.object({ listingId: z.string() }))
  .handler(async ({ data }) => {
    const { getListingUpdates } = await import("./db.server");
    return getListingUpdates(data.listingId);
  });

export const fetchActiveOffers = createServerFn({ method: "GET" })
  .inputValidator(z.object({ excludeListingId: z.string().optional(), limit: z.number().optional() }))
  .handler(async ({ data }) => {
    const { getActiveOffers } = await import("./db.server");
    return getActiveOffers(data.excludeListingId, data.limit);
  });
