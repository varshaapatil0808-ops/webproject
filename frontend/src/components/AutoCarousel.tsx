import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pause, Play, Sparkles } from 'lucide-react';

export interface CarouselItem {
  id: string | number;
  title: string;
  subtitle?: string;
  description?: string;
  badge?: string;
  imageUrl?: string | null;
  href?: string;
  onAction?: () => void;
  actionLabel?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return Boolean(window.matchMedia('(prefers-reduced-motion: reduce)')?.matches);
}

function SlideCard({ item }: { item: CarouselItem }) {
  return (
    <div className="flex items-start gap-3">
      {item.imageUrl ? (
        <img
          src={item.imageUrl}
          alt={item.title}
          loading="lazy"
          className="h-16 w-16 shrink-0 rounded-lg border border-warm-border object-cover dark:border-night-border"
        />
      ) : (
        <div className="mm-gradient flex h-16 w-16 shrink-0 items-center justify-center rounded-lg text-white opacity-90">
          <Sparkles className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {item.badge && (
            <span className="rounded-full bg-tealaccent/15 px-2 py-0.5 text-[11px] font-semibold text-tealaccent dark:text-tealaccent-bright">
              {item.badge}
            </span>
          )}
          {item.subtitle && (
            <span className="truncate text-[11px] text-ink-muted dark:text-[#9CA3AF]">{item.subtitle}</span>
          )}
        </div>
        <p className="text-sm font-semibold text-ink dark:text-[#F9FAFB]">{item.title}</p>
        {item.description && (
          <p className="line-clamp-2 text-xs text-ink-muted dark:text-[#9CA3AF]">{item.description}</p>
        )}
        {item.href && (
          <div className="pt-1">
            <Link
              to={item.href}
              className="inline-flex text-xs font-semibold text-tealaccent hover:underline dark:text-tealaccent-bright"
            >
              {item.actionLabel || 'Open'} →
            </Link>
          </div>
        )}
        {!item.href && item.onAction && (
          <div className="pt-1">
            <button
              type="button"
              onClick={item.onAction}
              className="inline-flex text-xs font-semibold text-tealaccent hover:underline dark:text-tealaccent-bright"
            >
              {item.actionLabel || 'Apply'} →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function AutoCarousel({
  title,
  items,
  intervalMs = 4200,
  emptyLabel = 'No highlights to show yet.',
}: {
  title: string;
  items: CarouselItem[];
  intervalMs?: number;
  emptyLabel?: string;
}) {
  const [index, setIndex] = useState(0);
  const [outgoingItem, setOutgoingItem] = useState<CarouselItem | null>(null);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const [transitionKey, setTransitionKey] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [paused, setPaused] = useState(() => prefersReducedMotion());
  const [hoverOrFocus, setHoverOrFocus] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const exitTimer = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const listener = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (e.matches) setPaused(true);
    };
    mq.addEventListener?.('change', listener);
    return () => mq.removeEventListener?.('change', listener);
  }, []);

  useEffect(() => {
    return () => {
      if (exitTimer.current) window.clearTimeout(exitTimer.current);
    };
  }, []);

  const count = items.length;
  const safeIndex = count > 0 ? index % count : 0;

  const transitionTo = useCallback(
    (nextIdx: number, dir: 'next' | 'prev') => {
      if (count <= 1) return;
      const current = items[safeIndex];
      if (!reducedMotion && current) {
        setOutgoingItem(current);
        if (exitTimer.current) window.clearTimeout(exitTimer.current);
        exitTimer.current = window.setTimeout(() => setOutgoingItem(null), 340);
      } else {
        setOutgoingItem(null);
      }
      setDirection(dir);
      setIndex((nextIdx + count) % count);
      setTransitionKey((k) => k + 1);
    },
    [count, items, safeIndex, reducedMotion],
  );

  const goNext = useCallback(() => {
    transitionTo(safeIndex + 1, 'next');
  }, [safeIndex, transitionTo]);

  const goPrev = useCallback(() => {
    transitionTo(safeIndex - 1, 'prev');
  }, [safeIndex, transitionTo]);

  useEffect(() => {
    if (count <= 1 || paused || hoverOrFocus || reducedMotion) return;
    const timer = window.setInterval(goNext, intervalMs);
    return () => window.clearInterval(timer);
  }, [count, paused, hoverOrFocus, reducedMotion, intervalMs, goNext]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'Home') {
      e.preventDefault();
      transitionTo(0, 'prev');
    } else if (e.key === 'End' && count > 0) {
      e.preventDefault();
      transitionTo(count - 1, 'next');
    }
  };

  if (count === 0) {
    return (
      <div className="mm-card text-center text-xs text-ink-muted dark:text-[#9CA3AF]">
        {emptyLabel}
      </div>
    );
  }

  const active = items[safeIndex];
  const inAnim = reducedMotion
    ? ''
    : direction === 'next'
      ? 'mm-carousel-in-next'
      : 'mm-carousel-in-prev';
  const outAnim = reducedMotion
    ? ''
    : direction === 'next'
      ? 'mm-carousel-out-next'
      : 'mm-carousel-out-prev';

  return (
    <section
      aria-roledescription="carousel"
      aria-label={title}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setHoverOrFocus(true)}
      onMouseLeave={() => setHoverOrFocus(false)}
      onFocus={() => setHoverOrFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setHoverOrFocus(false);
        }
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.changedTouches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(delta) > 40) {
          if (delta < 0) goNext();
          else goPrev();
        }
      }}
      className="mm-card relative overflow-hidden p-4 focus:outline-none focus:ring-2 focus:ring-tealaccent/40"
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="mm-gradient flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <h3 className="truncate text-sm font-semibold text-ink dark:text-[#F9FAFB]">{title}</h3>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {count > 1 && (
            <>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? `Play ${title}` : `Pause ${title}`}
                aria-pressed={paused}
                className="rounded-full border border-warm-border p-1.5 text-ink-muted transition duration-150 hover:bg-warm-hover hover:text-ink dark:border-night-border dark:text-[#9CA3AF] dark:hover:bg-night-hover dark:hover:text-[#F9FAFB]"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                onClick={goPrev}
                aria-label={`Previous slide in ${title}`}
                className="rounded-full border border-warm-border p-1.5 text-ink-muted transition duration-150 hover:bg-warm-hover hover:text-ink dark:border-night-border dark:text-[#9CA3AF] dark:hover:bg-night-hover dark:hover:text-[#F9FAFB]"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={goNext}
                aria-label={`Next slide in ${title}`}
                className="rounded-full border border-warm-border p-1.5 text-ink-muted transition duration-150 hover:bg-warm-hover hover:text-ink dark:border-night-border dark:text-[#9CA3AF] dark:hover:bg-night-hover dark:hover:text-[#F9FAFB]"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Carousel Viewport with Outgoing + Incoming In/Out Slide Animation */}
      <div className="relative overflow-hidden rounded-[10px] border border-warm-border bg-warm-surface dark:border-night-border dark:bg-night-surface">
        {outgoingItem && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-10 p-3.5 ${outAnim}`}
          >
            <SlideCard item={outgoingItem} />
          </div>
        )}

        <div
          key={`${active.id}-${transitionKey}`}
          role="group"
          aria-roledescription="slide"
          aria-label={`${safeIndex + 1} of ${count}: ${active.title}`}
          aria-live={paused || hoverOrFocus ? 'polite' : 'off'}
          className={`relative z-20 p-3.5 ${transitionKey > 0 ? inAnim : ''}`}
        >
          <SlideCard item={active} />
        </div>
      </div>

      {count > 1 && (
        <div className="mt-2.5 flex items-center justify-center gap-1.5">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              onClick={() => transitionTo(i, i >= safeIndex ? 'next' : 'prev')}
              aria-label={`Show slide ${i + 1}: ${item.title}`}
              aria-current={i === safeIndex ? 'true' : undefined}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                i === safeIndex
                  ? 'mm-gradient w-5'
                  : 'w-1.5 bg-warm-border hover:bg-ink-muted dark:bg-night-border dark:hover:bg-[#9CA3AF]'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
