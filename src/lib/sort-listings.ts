import type { Listing } from "@/types";

export type ListingSort = "recommended" | "az" | "za" | "area" | "category";

export const LISTING_SORTS = [
  { value: "recommended", label: "Recommended" },
  { value: "az", label: "Name A–Z" },
  { value: "za", label: "Name Z–A" },
  { value: "area", label: "Area" },
  { value: "category", label: "Type" },
] as const satisfies readonly { value: ListingSort; label: string }[];

/** Names sort without a leading "The" or "Ye Olde", so The Deep sits under D. */
const sortName = (name: string) => name.replace(/^(the|ye olde)\s+/i, "").toLowerCase();
const byName = (a: Listing, b: Listing) => sortName(a.name).localeCompare(sortName(b.name), "en-GB");

export function sortListings(listings: Listing[], sort: ListingSort): Listing[] {
  const list = [...listings];
  switch (sort) {
    case "az":
      return list.sort(byName);
    case "za":
      return list.sort((a, b) => byName(b, a));
    case "area":
      return list.sort((a, b) => (a.area ?? "").localeCompare(b.area ?? "", "en-GB") || byName(a, b));
    case "category":
      return list.sort((a, b) => (a.category ?? "").localeCompare(b.category ?? "", "en-GB") || byName(a, b));
    default:
      // Featured first, then hidden gems, keeping the original order within each group
      return list.sort((a, b) => Number(!!b.isFeatured) - Number(!!a.isFeatured) || Number(!!b.isHiddenGem) - Number(!!a.isHiddenGem));
  }
}
