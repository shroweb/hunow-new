import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

const INTERVAL_MS = 7000;

/**
 * The homepage's top stories, one at a time. Moves on by itself unless the visitor
 * prefers reduced motion, pauses while a mouse is over it or anything inside has focus,
 * and can be paused for good with the pause button.
 */
export function HeroSlider<T extends { id: string }>({
  items,
  labels,
  renderSlide,
}: {
  items: T[];
  /** Plain-text title of each slide, for the dots */
  labels: string[];
  renderSlide: (item: T, index: number) => ReactNode;
}) {
  const count = items.length;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [held, setHeld] = useState(false);
  const touchX = useRef<number | null>(null);
  const go = useCallback((i: number) => setIndex(((i % count) + count) % count), [count]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);
  useEffect(() => {
    if (!playing || held || count < 2) return;
    const timer = window.setTimeout(() => go(index + 1), INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [playing, held, index, count, go]);

  return (
    <div
      className="home-slider"
      role="region"
      aria-roledescription="carousel"
      aria-label="Top stories"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHeld(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(index - 1);
        if (e.key === "ArrowRight") go(index + 1);
      }}
      onTouchStart={(e) => {
        touchX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        const end = e.changedTouches[0]?.clientX;
        if (start == null || end == null || Math.abs(end - start) < 50) return;
        go(index + (end < start ? 1 : -1));
      }}
    >
      <div className="home-slider-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {items.map((item, i) => (
          <div
            key={item.id}
            className="home-slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== index}
            inert={i !== index}
          >
            {renderSlide(item, i)}
          </div>
        ))}
      </div>
      <div className="home-slider-controls">
        <button type="button" className="home-slider-btn" onClick={() => go(index - 1)} aria-label="Previous story">
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <div className="home-slider-dots">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              className="home-slider-dot"
              onClick={() => go(i)}
              aria-label={`Story ${i + 1}: ${labels[i] ?? ""}`}
              aria-current={i === index ? "true" : undefined}
            />
          ))}
        </div>
        <button type="button" className="home-slider-btn" onClick={() => go(index + 1)} aria-label="Next story">
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="home-slider-btn"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause the slideshow" : "Play the slideshow"}
        >
          {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
