'use client';

import { Suspense, useCallback, useMemo } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/empty-state';
import { cn } from '@/lib/utils';
import isApiError from '@/lib/isApiError';
import { type ContestPhase, getContestPhase, totalPrizeUsd } from '@/lib/contests/phase';
import { useAuth } from '@/store/AuthContext';
import { useGetContestsQuery, useGetMyContestInterestsQuery, type Contest } from '@/services/api/contestsApi';
import { useGetAllBrandsQuery } from '@/services/api/brands';

import { FandomRow } from '@/components/explore/fandom-row';
import { ContestCard, ContestCardSkeleton } from '@/components/explore/explore-cards';
import { NotifyMeButton } from '@/components/contests/notify-me-button';

/**
 * Contests — browse every public contest, Moctale-style:
 * phase chips with live counts, a brand filter row, sort, and a poster grid.
 * Upcoming contests carry "Notify me". Filters live in the URL
 * (?phase=&brand=&sort=) so views can be shared.
 */

type PhaseTab = 'open' | 'upcoming' | 'past' | 'all';
const TABS: { key: PhaseTab; label: string; phases: ContestPhase[] | null }[] = [
  { key: 'open', label: 'Open now', phases: ['open'] },
  { key: 'upcoming', label: 'Coming up', phases: ['upcoming'] },
  { key: 'past', label: 'Judging & winners', phases: ['closed', 'judging', 'completed'] },
  { key: 'all', label: 'All', phases: null },
];

type Sort = 'deadline' | 'prize' | 'newest';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'deadline', label: 'Closing soonest' },
  { key: 'prize', label: 'Biggest prize' },
  { key: 'newest', label: 'Newest' },
];

const PHASE_ORDER: Record<ContestPhase, number> = { open: 0, upcoming: 1, closed: 2, judging: 3, completed: 4, draft: 5 };

export default function ContestsPage() {
  return (
    <Suspense fallback={null}>
      <ContestsInner />
    </Suspense>
  );
}

function ContestsInner() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user } = useAuth();

  const requestedTab = params.get('phase') as PhaseTab | null;
  const sort = (SORTS.some((s) => s.key === params.get('sort')) ? params.get('sort') : 'deadline') as Sort;
  const brandSlug = params.get('brand');

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router]
  );

  const { data, isLoading, isError, error, refetch, isFetching } = useGetContestsQuery({ limit: 100 });
  const { data: brandsData, isLoading: brandsLoading } = useGetAllBrandsQuery({
    limit: 20,
    offset: 0,
    sortBy: 'followers_count',
    sortOrder: 'desc',
    status: 'active',
  });
  const brands = brandsData?.brands ?? [];
  const activeBrand = brands.find((b) => b.slug === brandSlug);
  const { data: interests } = useGetMyContestInterestsQuery(undefined, { skip: !user });
  const interested = useMemo(() => new Set(interests?.contest_ids ?? []), [interests]);

  const all = useMemo(() => {
    const now = Date.now();
    return (data?.contests ?? [])
      .map((c: Contest) => ({ ...c, phase: getContestPhase(c, now) }))
      .filter((c) => c.phase !== 'draft')
      .filter((c) => !brandSlug || c.brand_slug === brandSlug || c.brand_id === activeBrand?.id);
  }, [data, brandSlug, activeBrand?.id]);

  const counts = useMemo(() => {
    const out = { open: 0, upcoming: 0, past: 0, all: all.length } as Record<PhaseTab, number>;
    for (const t of TABS) if (t.phases) out[t.key] = all.filter((c) => t.phases!.includes(c.phase)).length;
    return out;
  }, [all]);

  // Default to "Open now", unless nothing is open — then show everything.
  const tabKey: PhaseTab = requestedTab && TABS.some((t) => t.key === requestedTab)
    ? requestedTab
    : counts.open > 0 || isLoading ? 'open' : 'all';
  const tab = TABS.find((t) => t.key === tabKey)!;

  const list = useMemo(() => {
    const filtered = tab.phases ? all.filter((c) => tab.phases!.includes(c.phase)) : all;
    const time = (s?: string | null) => (s ? new Date(s).getTime() : 0);
    return [...filtered].sort((a, b) => {
      if (sort === 'prize') return totalPrizeUsd(b.prizes) - totalPrizeUsd(a.prizes);
      if (sort === 'newest') return time(b.created_at) - time(a.created_at);
      // Closing soonest: open first by deadline, upcoming by opening date, past most recent first.
      const byPhase = PHASE_ORDER[a.phase] - PHASE_ORDER[b.phase];
      if (byPhase) return byPhase;
      if (a.phase === 'upcoming') return time(a.start_date) - time(b.start_date);
      if (a.phase === 'open') return time(a.submission_end_date) - time(b.submission_end_date);
      return time(b.submission_end_date) - time(a.submission_end_date);
    });
  }, [all, tab, sort]);

  return (
    <div className="container px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6">
        <h1 className="text-3xl font-extrabold md:text-4xl">Contests</h1>
        <p className="mt-1 text-muted-foreground">
          Official fan art contests from the brands you love. Win cash, licensing and real merch.
        </p>
      </header>

      <div className="sticky top-[var(--nav-h)] z-20 -mx-4 flex flex-wrap items-center justify-between gap-3 bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <div role="group" aria-label="Contest phase" className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              aria-pressed={tabKey === t.key}
              onClick={() => setParams({ phase: t.key })}
              className={cn(
                'inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition',
                tabKey === t.key
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:border-primary/40 hover:text-foreground'
              )}
            >
              {t.label}
              {!isLoading && (
                <span
                  className={cn(
                    'rounded-full px-1.5 text-xs tabular-nums',
                    tabKey === t.key ? 'bg-white/20' : 'bg-muted'
                  )}
                >
                  {counts[t.key]}
                </span>
              )}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Sort</span>
          <select
            value={sort}
            onChange={(e) => setParams({ sort: e.target.value === 'deadline' ? null : e.target.value })}
            className="h-9 rounded-full border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <section aria-label="Filter by brand" className="mt-4 space-y-2">
        <FandomRow brands={brands} selected={brandSlug} onSelect={(slug) => setParams({ brand: slug })} loading={brandsLoading} />
        {brandSlug && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            Contests from <span className="font-medium text-foreground">{activeBrand?.name ?? brandSlug}</span>
            <button type="button" onClick={() => setParams({ brand: null })} className="inline-flex items-center gap-1 font-medium text-accent-foreground hover:underline">
              <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear
            </button>
          </p>
        )}
      </section>

      <div className="mt-6">
        {isError ? (
          <div className="rounded-2xl border p-8 text-center">
            <p className="font-medium">Contests didn't load.</p>
            {isApiError(error) && error.data?.message && <p className="mt-1 text-sm text-muted-foreground">{error.data.message}</p>}
            <Button variant="outline" className="mt-4 rounded-full" onClick={() => refetch()} disabled={isFetching}>
              {isFetching ? 'Retrying…' : 'Try again'}
            </Button>
          </div>
        ) : isLoading ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <li key={i}>
                <ContestCardSkeleton className="w-full sm:w-full" />
              </li>
            ))}
          </ul>
        ) : list.length === 0 ? (
          <EmptyState
            title={
              tabKey === 'open'
                ? 'Nothing open right now'
                : tabKey === 'upcoming'
                  ? 'No contests announced yet'
                  : 'No contests here yet'
            }
            description={
              brandSlug
                ? 'This brand has nothing in this list. Follow them to hear about their next contest.'
                : tabKey === 'open'
                  ? 'New contests open regularly. See what is coming up and get notified.'
                  : 'Check the other tabs, or come back soon.'
            }
            actionLabel={tabKey === 'open' ? 'See what is coming up' : 'See all contests'}
            actionLink={tabKey === 'open' ? '/explore/contests?phase=upcoming' : '/explore/contests?phase=all'}
          />
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {list.map((c) => (
              <li key={c.id} className="flex flex-col gap-2">
                <ContestCard
                  contest={c}
                  className="w-full sm:w-full"
                  brand={
                    c.brand_name
                      ? { id: c.brand_id, name: c.brand_name, slug: c.brand_slug ?? '', logo_url: c.brand_logo ?? null }
                      : brands.find((b) => b.id === c.brand_id)
                  }
                />
                {c.phase === 'upcoming' && (
                  <NotifyMeButton
                    contestId={c.id}
                    contestTitle={c.title}
                    interested={user ? interested.has(c.id) : false}
                    className="w-full rounded-full"
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
