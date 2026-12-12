import { useEffect, useRef, useState } from "react";
import { img, imgWebp, imgSrcSet } from "@/data/seed";

interface ResponsiveImageProps {
  id: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  loading?: "lazy" | "eager";
  fetchPriority?: "high" | "low" | "auto";
  sizes?: string;
  /** Leave out smaller files than this, so phones never pick a blurry one. */
  minWidth?: number;
}

const DEFAULT_SIZES = "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw";
const SRC_WIDTHS = [400, 600, 800, 1200, 1600];
// Local, network-independent last resort: no broken-image icon or repeated request.
const UNAVAILABLE_IMAGE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400"><rect width="600" height="400" fill="#16223A"/><g fill="none" stroke="#738095" stroke-width="5" stroke-linejoin="round"><rect x="258" y="161" width="84" height="66" rx="5"/><circle cx="282" cy="183" r="8"/><path d="m261 221 26-24 17 15 15-12 21 21"/></g></svg>',
)}`;

export function ResponsiveImage({
  id,
  alt,
  width,
  height,
  className = "",
  loading = "lazy",
  fetchPriority,
  sizes = DEFAULT_SIZES,
  minWidth,
}: ResponsiveImageProps) {
  const webpSrc = imgWebp(id, width, height);
  const fallbackSrc = img(id, width, height);
  const srcSet = withMinWidth(imgSrcSet(id, SRC_WIDTHS, height), minWidth);
  const [failure, setFailure] = useState<{ source: string; count: number } | null>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  // An SSR image can fail before React attaches its error listener.
  useEffect(() => {
    if (imageRef.current?.complete && imageRef.current.naturalWidth === 0) {
      setFailure({ source: fallbackSrc, count: 1 });
    }
  }, [fallbackSrc]);
  // A reused card must retry when its image changes, without an effect that flashes
  // the old fallback after navigation.
  const failures = failure?.source === fallbackSrc ? failure.count : 0;
  const unavailable = failures >= 2;
  const usePicture = Boolean(webpSrc) && failures === 0;
  // If a resized copy fails, try the original; after that show a plain panel rather than
  // a stock photo of something else.
  const source = unavailable ? UNAVAILABLE_IMAGE : fallbackSrc;

  const image = (
    <img
      ref={imageRef}
      src={source}
      alt={unavailable ? (alt ? "Image unavailable" : "") : alt}
      width={width}
      height={height}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
      onError={
        unavailable
          ? undefined
          : () =>
              setFailure({
                source: fallbackSrc,
                count: usePicture ? 1 : 2,
              })
      }
      className={className}
      srcSet={usePicture ? srcSet : undefined}
      sizes={usePicture ? sizes : undefined}
    />
  );

  // Removing the entire picture/source and img srcSet is essential: otherwise
  // the browser keeps selecting the failed candidate even after src changes.
  if (!usePicture) return image;

  return (
    <picture>
      <source srcSet={srcSet ?? webpSrc} sizes={sizes} />
      {image}
    </picture>
  );
}

/** Drops srcset entries narrower than minWidth. */
export function withMinWidth(srcSet: string | undefined, minWidth?: number) {
  if (!srcSet || !minWidth) return srcSet;
  const kept = srcSet.split(", ").filter((entry) => Number(entry.match(/ (\d+)w$/)?.[1] ?? 0) >= minWidth);
  return kept.length ? kept.join(", ") : srcSet;
}
