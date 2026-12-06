'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Trophy } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { contestHref } from '@/lib/links';
import { formatPrizePool } from '@/lib/contests/phase';
import { countdownParts } from '@/lib/explore/deadline';
import type { Contest } from '@/services/api/contestsApi';
import type { BrandLite } from './explore-cards';

const ROTATE_MS = 7000;

/**
 * Spotlight ("Talk of the Town"): the biggest open contests, one at a time.
 * Auto-advances, but pauses on hover, on keyboard focus, when the tab is
 * hidden, and entirely when the OS asks for reduced motion.
 */
export function ExploreSpotlight({
  contests,
  brands,
  loading,
}: {
  contests: Contest[];
  brands: Map<string, BrandLite>;
  loading: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const reduceMotion = useRef(false);

  useEffect(() => {
    reduceMotion.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  // Countdown tick (once a minute is enough for "4d 06h 12m").
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (contests.length < 2 || paused || reduceMotion.current) return;
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') setIndex((i) => (i + 1) % contests.length);
    }, ROTATE_MS);
    return () => clearInterval(t);
  }, [contests.length, paused]);

  useEffect(() => {
    if (index >= contests.length) setIndex(0);
  }, [contests.length, index]);

  if (loading) return <Skeleton className="h-[300px] w-full rounded-2xl md:h-[340px]" />;
  if (!contests.length) return null;

  const c = contests[Math.min(index, contests.length - 1)];
  // Unreachable (length checked above) but noUncheckedIndexedAccess can't know that.
  if (!c) return null;
  const brand = brands.get(c.brand_id);
  const left = countdownParts(c.submission_end_date, now);

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Spotlight contests"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="relative overflow-hidden rounded-2xl bg-inverse text-inverse-foreground"
    >
      {c.hero_image && (
        <img
          key={c.id}
          src={c.hero_image}
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-60 motion-safe:animate-fade-in-up"
        />
      )}
      {/* Readability scrim: text always sits on a dark area of the image. */}
      <div className="absolute inset-0 bg-gradient-to-t from-inverse via-inverse/70 to-inverse/10 md:bg-gradient-to-r md:from-inverse md:via-inverse/70 md:to-transparent" />

      <div
        className="relative flex min-h-[300px] flex-col justify-end gap-4 p-5 md:min-h-[340px] md:p-8"
        aria-live={paused ? 'polite' : 'off'}
      >
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
          <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
          Spotlight · open for entries
        </span>

        <div className="max-w-xl">
          <h2 className="text-2xl font-extrabold leading-tight md:text-4xl text-balance">{c.title}</h2>
          <p className="mt-2 text-sm text-inverse-muted">
            {brand?.name ? `Hosted by ${brand.name} · ` : ''}
            {formatPrizePool(c.prizes)} prize pool
            {typeof c.entry_count === 'number' ? ` · ${Number(c.entry_count)} entries so far` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex gap-2" aria-label="Time left to enter">
            {[
              [left.days, 'days'],
              [left.hours, 'hrs'],
              [left.minutes, 'min'],
            ].map(([v, l]) => (
              <div key={l as string} className="min-w-[56px] rounded-lg bg-white/10 px-2.5 py-1.5 text-center">
                <div className="text-xl font-bold tabular-nums leading-none">{String(v).padStart(2, '0')}</div>
                <div className="mt-1 text-[11px] uppercase tracking-wide text-inverse-muted">{l}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="lg" className="rounded-full">
              <Link href={contestHref(c)}>
                Submit your art <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            {brand?.slug && (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="rounded-full border-white/40 bg-transparent text-inverse-foreground hover:bg-white hover:text-foreground"
              >
                <Link href={`/brand/${brand.slug}`}>About {brand.name}</Link>
              </Button>
            )}
          </div>
        </div>

        {contests.length > 1 && (
          <div className="flex gap-1.5" role="group" aria-label="Choose spotlight contest">
            {contests.map((x, i) => (
              <button
                key={x.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show ${x.title}`}
                aria-current={i === index}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  i === index ? 'w-6 bg-primary' : 'w-2 bg-white/40 hover:bg-white/70'
                )}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
