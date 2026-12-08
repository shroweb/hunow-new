import { useEffect, useRef, useState } from "react";
import { CANONICAL_BASE, formatTitle } from "@/lib/seo-meta";
import type { SeoMeta } from "@/types";

interface Props {
  defaultValue?: SeoMeta;
  /** Suggested fallback values shown as placeholders */
  fallbackTitle?: string;
  fallbackDescription?: string;
  fallbackImage?: string;
  pagePath?: string;
  initiallyOpen?: boolean;
}

const cls = "w-full bg-white border border-foreground/20 px-3 py-2 font-mono text-xs";

function LenHint({ value, max }: { value: string; max: number }) {
  const len = value.length;
  const over = len > max;
  return (
    <span className={over ? "text-red-500 font-bold" : "text-muted-foreground"}>
      {len}/{max}
      {over ? " — consider shortening" : ""}
    </span>
  );
}

export function SeoFields({
  defaultValue,
  fallbackTitle,
  fallbackDescription,
  fallbackImage,
  pagePath,
  initiallyOpen = false,
}: Props) {
  const [open, setOpen] = useState(initiallyOpen);
  const v = defaultValue ?? {};
  const [titleVal, setTitleVal] = useState(v.title ?? "");
  const [descVal, setDescVal] = useState(v.description ?? "");
  const panel = useRef<HTMLDetailsElement>(null);
  const [source, setSource] = useState({ title: fallbackTitle, description: fallbackDescription });
  const [noIndex, setNoIndex] = useState(!!v.noIndex);

  useEffect(() => {
    const form = panel.current?.closest("form");
    if (!form) return;
    const sync = (event?: Event) => {
      if (event && !(event.target instanceof HTMLElement && ["title", "name", "excerpt", "description"].includes(event.target.getAttribute("name") ?? ""))) return;
      const data = new FormData(form);
      setSource({
        title: String(data.get("title") ?? data.get("name") ?? ""),
        description: String(data.get("excerpt") ?? data.get("description") ?? ""),
      });
    };
    sync();
    form.addEventListener("input", sync);
    return () => form.removeEventListener("input", sync);
  }, []);

  useEffect(() => {
    if (!initiallyOpen) return;
    setOpen(true);
    panel.current?.scrollIntoView({ block: "start" });
  }, [initiallyOpen]);

  const previewTitle = formatTitle(titleVal.trim() || source.title);
  const previewDescription = descVal.trim() || source.description?.replace(/<[^>]*>/g, " ").trim();
  const [canonical, setCanonical] = useState(v.canonicalUrl ?? "");
  const previewUrl = canonical.trim() || `${CANONICAL_BASE}${pagePath ?? ""}`;


  return (
    <details
      ref={panel}
      id="seo-fields"
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
      className="border border-foreground/30 bg-stone-50"
    >
      <summary className="cursor-pointer select-none px-4 py-3 text-[10px] font-mono uppercase tracking-widest flex items-center justify-between">
        <span>SEO & Social</span>
        <span className="text-muted-foreground">{open ? "Hide" : "Edit"}</span>
      </summary>
      <div className="p-4 space-y-3 border-t border-foreground/20">
        {/* Search preview */}
        {(titleVal || source.title) && (
          <div className="bg-white border border-foreground/10 p-3 rounded text-xs mb-1">
            <div className="text-[10px] font-mono uppercase text-muted-foreground mb-1">
              Search preview
            </div>
            <div className="text-[#1a0dab] text-sm leading-snug truncate">
              {previewTitle}
            </div>
            <div className="text-[#006621] text-[11px] break-all">{previewUrl}</div>
            <div className="text-[#545454] text-[11px] line-clamp-2 mt-0.5">
              {previewDescription || "Add a summary or search description."}
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Leave overrides blank to use the page details. Search engines may show a different title or excerpt.
        </p>
        {noIndex && <p className="text-sm font-medium text-amber-800">This page is set to be excluded from search.</p>}
        <div>
          <label htmlFor="seo-title" className="block text-[10px] font-mono uppercase mb-1">
            Meta title <LenHint value={titleVal} max={60} />
          </label>
          <input
            id="seo-title"
            name="seo.title"
            value={titleVal}
            onChange={(e) => setTitleVal(e.target.value)}
            placeholder={source.title || "Uses the page title"}
            className={cls}
          />
        </div>
        <div>
          <label htmlFor="seo-description" className="block text-[10px] font-mono uppercase mb-1">
            Meta description <LenHint value={descVal} max={160} />
          </label>
          <textarea
            id="seo-description"
            name="seo.description"
            value={descVal}
            onChange={(e) => setDescVal(e.target.value)}
            rows={2}
            placeholder={source.description || "Uses the page summary"}
            className={cls}
          />
        </div>
        <div>
          <label htmlFor="seo-ogImage" className="block text-[10px] font-mono uppercase mb-1">
            Social share image URL
          </label>
          <input
            id="seo-ogImage"
            name="seo.ogImage"
            defaultValue={v.ogImage}
            placeholder={fallbackImage ?? "Defaults to featured image"}
            className={cls}
          />
        </div>
        <div>
          <label htmlFor="seo-canonicalUrl" className="block text-[10px] font-mono uppercase mb-1">
            Canonical URL <span className="text-muted-foreground">(optional)</span>
          </label>
          <input
            id="seo-canonicalUrl"
            name="seo.canonicalUrl"
            type="url"
            value={canonical}
            onChange={(e) => setCanonical(e.target.value)}
            placeholder="Leave blank for default"
            className={cls}
          />
        </div>
        <label className="flex items-center gap-2 text-[11px] font-mono uppercase pt-1">
          <input type="checkbox" name="seo.noIndex" checked={noIndex} onChange={(e) => setNoIndex(e.target.checked)} />
          Hide from search engines (noindex)
        </label>
      </div>
    </details>
  );
}
