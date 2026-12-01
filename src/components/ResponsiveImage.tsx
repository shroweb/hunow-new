import { useEffect, useRef, useState } from "react";
import { img, imgWebp, imgSrcSet, DEFAULT_FALLBACK_IMAGE } from "@/data/seed";

interface ResponsiveImageProps {
  id: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
  loading?: "lazy" | "eager";
  fetchPriority?: "high" | "low" | "auto";
  sizes?: string;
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
}: ResponsiveImageProps) {
  const webpSrc = imgWebp(id, width, height);
  const fallbackSrc = img(id, width, height);
  const srcSet = imgSrcSet(id, SRC_WIDTHS, height);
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
  const source = unavailable
    ? UNAVAILABLE_IMAGE
    : failures === 1
      ? DEFAULT_FALLBACK_IMAGE
      : fallbackSrc;

  const image = (
    <img
      ref={imageRef}
      src={source}
      alt={failures > 0 ? (alt ? "Image unavailable" : "") : alt}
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
                count: source === DEFAULT_FALLBACK_IMAGE ? 2 : failures + 1,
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
      <source type="image/webp" srcSet={srcSet ?? webpSrc} sizes={sizes} />
      {image}
    </picture>
  );
}
