import type { Listing } from "@/types";

export const EAT_DRINK_CATEGORIES = ["Restaurants", "Cafes", "Bars & Pubs"];
/** Areas close enough together to walk between. */
const CENTRAL_AREAS = ["City Centre", "Old Town", "Marina", "Fruit Market"];

/**
 * Food and drink near an event: same area first, then the rest of the walkable
 * centre. Returns nothing when the venue's area isn't known, rather than
 * suggesting places across the city.
 */
export function pickNearbyEatDrink(
  candidates: Listing[],
  venueArea: string | undefined,
  address: string,
) {
  const centralPostcode = /\bHU[12]\s+\d[A-Z]{2}\b/i.test(address);
  const area = venueArea || (centralPostcode ? "City Centre" : undefined);
  if (!area) return [];
  const sameArea = candidates.filter((l) => l.area === area);
  const nearbyAreas = CENTRAL_AREAS.includes(area)
    ? candidates.filter((l) => l.area !== area && CENTRAL_AREAS.includes(l.area ?? ""))
    : [];
  return [...sameArea, ...nearbyAreas].slice(0, 3);
}
