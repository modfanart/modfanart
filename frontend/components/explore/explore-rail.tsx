'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '@/lib/utils';

/**
 * A titled horizontal row ("rail"), the core Explore pattern.
 * - Swipe/scroll on touch, with snap points.
 * - Arrow buttons on desktop, shown only when there is more to scroll.
 * - Renders nothing when it has no items and isn't loading, so empty rails
 *   don't leave holes in the page.
 */
export function ExploreRail({
  title,
  subtitle,
  href,
  seeAllLabel = 'See all',
  loading = false,
  isEmpty = false,
  skeleton,
  children,
  className,
}: {
  title: string;
  subtitle?: string | undefined;
  href?: string | undefined;
  seeAllLabel?: string | undefined;
  loading?: boolean | undefined;
  isEmpty?: boolean | undefined;
  /** Placeholder cards shown while loading. */
  skeleton?: React.ReactNode | undefined;
  children: React.ReactNode;
  className?: string | undefined;
}) {
  const headingId = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const update = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    update();
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update, loading]);

  const scrollBy = (dir: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: 'smooth' });
  };

  if (!loading && isEmpty) return null;

  return (
    <section aria-labelledby={headingId} className={cn('relative', className)}>
      <div className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 id={headingId} className="text-lg font-semibold md:text-xl">
            {title}
          </h2>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <div className="hidden gap-1 md:flex">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              disabled={!canPrev}
              aria-label={`Scroll ${title} left`}
              className="flex h-8 w-8 items-center justify-center rounded-full border bg-background transition hover:bg-accent disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              disabled={!canNext}
              aria-label={`Scroll ${title} right`}
              className="flex h-8 w-8 items-center justify-center rounded-full border bg-background transition hover:bg-accent disabled:opacity-30"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {href && (
            <Link
              href={href}
              className="ml-2 inline-flex items-center gap-1 text-sm font-medium text-accent-foreground hover:underline"
            >
              {seeAllLabel}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <div
        ref={scroller}
        onScroll={update}
        className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-px-4 px-4 pb-2 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden"
        role="list"
        aria-busy={loading}
      >
        {loading ? skeleton : children}
      </div>
    </section>
  );
}

/** Wrap each rail item so it snaps and is announced as a list item. */
export function RailItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="listitem" className={cn('shrink-0 snap-start', className)}>
      {children}
    </div>
  );
}
