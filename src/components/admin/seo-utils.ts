import type { SeoMeta } from "@/types";

/** Pull SeoMeta out of a FormData submission. */
export function readSeo(fd: FormData): SeoMeta | undefined {
  const seo: SeoMeta = {
    title: String(fd.get("seo.title") || "").trim() || undefined,
    description: String(fd.get("seo.description") || "").trim() || undefined,
    ogImage: String(fd.get("seo.ogImage") || "").trim() || undefined,
    canonicalUrl: String(fd.get("seo.canonicalUrl") || "").trim() || undefined,
    noIndex: fd.get("seo.noIndex") === "on" || undefined,
  };
  const hasAny = Object.values(seo).some((x) => x !== undefined && x !== false);
  return hasAny ? seo : undefined;
}
