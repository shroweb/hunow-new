import { createServerFn } from "@tanstack/react-start";

/**
 * Names that are also everyday words, so linking them in a story would
 * often be wrong ("a cognac", "the hearth").
 */
const AMBIGUOUS = new Set(["atom", "pave", "nibble", "cognac", "hearth", "the kingston"]);

/** Published places as link targets for story text, loaded on the server. */
export const fetchPlaceLinks = createServerFn({ method: "GET" }).handler(async () => {
  const { getStoreFromDatabase } = await import("./store.functions");
  const store = await getStoreFromDatabase().catch(() => null);
  return (store?.listings ?? [])
    .filter((l) => (!l.status || l.status === "published") && !l.seo?.noIndex && l.slug)
    .filter((l) => l.name.length >= 5 && !AMBIGUOUS.has(l.name.toLowerCase()))
    .map((l) => ({ name: l.name, path: `/places/${l.slug}` }));
});
