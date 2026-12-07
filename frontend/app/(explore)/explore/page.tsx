'use client';

import { Suspense, useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight, Megaphone, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/empty-state';
import { cn } from '@/lib/utils';
import { getContestPhase, totalPrizeUsd } from '@/lib/contests/phase';
import { useAuth } from '@/store/AuthContext';

import { useGetUsersByRoleSlugQuery } from '@/services/api/userApi';
import { useGetAllBrandsQuery, useGetBrandBySlugQuery } from '@/services/api/brands';
import type { Brand } from '@/services/api/brands';
import {
  useGetContestsByStatusQuery,
  useGetMyContestInterestsQuery,
} from '@/services/api/contestsApi';
import type { Contest } from '@/services/api/contestsApi';
import { useGetArtworksQuery } from '@/services/api/artworkApi';

import { ExploreRail, RailItem } from '@/components/explore/explore-rail';
import { ExploreSpotlight } from '@/components/explore/explore-spotlight';
import { ExploreSearch } from '@/components/explore/explore-search';
import { FandomRow } from '@/components/explore/fandom-row';
import {
  ArtistCard,
  ArtistCardSkeleton,
  ArtworkCard,
  ArtworkCardSkeleton,
  BrandCard,
  BrandCardSkeleton,
  ContestCard,
  ContestCardSkeleton,
  UpcomingRow,
  WinnerCard,
} from '@/components/explore/explore-cards';
import type { BrandLite } from '@/components/explore/explore-cards';

/**
 * Explore — discovery hub, modelled on Moctale's explore:
 *   spotlight → search → type chips → "your fandoms" filter → intent rails
 *   (closing soon, trending fan art, rising artists, coming up, winners).
 * View and brand filter live in the URL (?view=&brand=) so a filtered page
 * can be shared or bookmarked.
 */

type View = 'all' | 'contests' | 'art' | 'artists' | 'brands';
const VIEWS: { key: View; label: string }[] = [
  { key: 'all', label: 'For you' },
  { key: 'contests', label: 'Contests' },
  { key: 'art', label: 'Fan art' },
  { key: 'artists', label: 'Artists' },
  { key: 'brands', label: 'Brands' },
];

const RAIL = 12;

function repeat(n: number, node: React.ReactNode) {
  return Array.from({ length: n }).map((_, i) => <RailItem key={i}>{node}</RailItem>);
}

export default function ExplorePage() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return (
    <Suspense fallback={null}>
      <ExploreInner />
    </Suspense>
  );
}

function ExploreInner() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user } = useAuth();

  const view = (VIEWS.some((v) => v.key === params.get('view')) ? params.get('view') : 'all') as View;
  const brandSlug = params.get('brand');
  const [query, setQuery] = useState('');

  const setParam = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(params.toString());
      if (value) next.set(key, value);
      else next.delete(key);
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router]
  );

  const show = (...views: View[]) => view === 'all' || views.includes(view);

  /* ── Brands: fandom row, popular brands, and names/logos for contests ── */
  const { data: brandsData, isLoading: brandsLoading } = useGetAllBrandsQuery({
    limit: 20,
    offset: 0,
    sortBy: 'followers_count',
    sortOrder: 'desc',
    status: 'active',
  });
  const brands: Brand[] = brandsData?.brands ?? [];
  const brandMap = useMemo(() => new Map<string, BrandLite>(brands.map((b) => [b.id, b])), [brands]);

  // A shared ?brand= link may name a brand outside the top 20.
  const listedBrand = brands.find((b) => b.slug === brandSlug);
  const { data: fetchedBrand } = useGetBrandBySlugQuery(brandSlug ?? '', {
    skip: !brandSlug || brandsLoading || !!listedBrand,
  });
  const activeBrand: Brand | undefined = brandSlug ? listedBrand ?? fetchedBrand : undefined;
  const brandId = activeBrand?.id;
  const waitingForBrand = !!brandSlug && !brandId && brandsLoading;

  const brandFor = useCallback(
    (c: Contest): BrandLite | undefined =>
      brandMap.get(c.brand_id) ??
      (activeBrand && activeBrand.id === c.brand_id ? activeBrand : undefined) ??
      (c.brand_name
        ? { id: c.brand_id, name: c.brand_name, slug: c.brand_slug ?? '', logo_url: c.brand_logo ?? null }
        : undefined),
    [brandMap, activeBrand]
  );

  /* ── Contests ── */
  const brandArg = brandId ? { brand_id: brandId } : {};
  const { data: liveData, isLoading: liveLoading } = useGetContestsByStatusQuery(
    { status: 'live', sort: 'submission_end_date', order: 'asc', limit: 30, ...brandArg },
    { skip: waitingForBrand }
  );
  const { data: publishedData, isLoading: publishedLoading } = useGetContestsByStatusQuery(
    { status: 'published', sort: 'start_date', order: 'asc', limit: 12, ...brandArg },
    { skip: waitingForBrand || !show('contests') }
  );
  const { data: completedData, isLoading: completedLoading } = useGetContestsByStatusQuery(
    { status: 'completed', sort: 'updated_at', order: 'desc', limit: RAIL, ...brandArg },
    { skip: waitingForBrand || !show('contests') }
  );
  const { data: interestsData } = useGetMyContestInterestsQuery(undefined, { skip: !user });
  const interested = useMemo(() => new Set(interestsData?.contest_ids ?? []), [interestsData]);

  const { open, upcoming, spotlight } = useMemo(() => {
    const live = liveData?.contests ?? [];
    const open = live.filter((c) => getContestPhase(c) === 'open');
    const upcoming = [...live, ...(publishedData?.contests ?? [])]
      .filter((c) => getContestPhase(c) === 'upcoming')
      .sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime())
      .slice(0, 6);
    // Spotlight: the richest open contests, preferring ones with artwork.
    const spotlight = [...open]
      .sort(
        (a, b) =>
          Number(!!b.hero_image) - Number(!!a.hero_image) || totalPrizeUsd(b.prizes) - totalPrizeUsd(a.prizes)
      )
      .slice(0, 5);
    return { open, upcoming, spotlight };
  }, [liveData, publishedData]);
  const winners = completedData?.contests ?? [];

  /* ── Fan art ── */
  const artBrand = brandId ? { brand: brandId } : {};
  const { data: trendingRecent, isLoading: trendingLoading } = useGetArtworksQuery(
    { sort: 'popular', since_days: 30, limit: RAIL, ...artBrand },
    { skip: waitingForBrand || !show('art') }
  );
  // Small catalogue: if the last 30 days are thin, fall back to all-time.
  const needAllTime = !!trendingRecent && trendingRecent.artworks.length < 4;
  const { data: trendingAll, isLoading: trendingAllLoading } = useGetArtworksQuery(
    { sort: 'popular', limit: RAIL, ...artBrand },
    { skip: !needAllTime }
  );
  const trending = needAllTime ? trendingAll?.artworks ?? [] : trendingRecent?.artworks ?? [];
  const trendingIds = new Set(trending.map((a) => a.id));
  const { data: freshData, isLoading: freshLoading } = useGetArtworksQuery(
    { sort: 'newest', limit: RAIL, ...artBrand },
    { skip: waitingForBrand || !show('art') }
  );
  // Don't repeat the same pieces in two rows.
  const fresh = (freshData?.artworks ?? []).filter((a) => !trendingIds.has(a.id));

  /* ── Artists ── */
  const { data: artistsData, isLoading: artistsLoading } = useGetUsersByRoleSlugQuery(
    { roleSlug: 'ARTIST', page: 1, limit: RAIL },
    { skip: !show('artists') || !!brandSlug }
  );
  const artists = artistsData?.users ?? [];

  const contentLoading = liveLoading || trendingLoading || freshLoading;
  const nothingAtAll =
    !contentLoading &&
    !open.length &&
    !upcoming.length &&
    !winners.length &&
    !trending.length &&
    !fresh.length &&
    (view === 'all' || view === 'contests' || view === 'art');

  return (
    <div className="min-h-screen bg-background">
      <div className="container space-y-8 px-4 py-6 md:space-y-10 md:px-6 md:py-8">
        <h1 className="sr-only">Explore MOD</h1>

        {show('contests') && (
          <ExploreSpotlight contests={spotlight} brands={brandMap} loading={liveLoading || waitingForBrand} />
        )}

        {/* Search + type chips, kept in reach while scrolling */}
        <div className="sticky top-[var(--nav-h)] z-30 -mx-4 space-y-3 bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
          <ExploreSearch onQueryChange={setQuery} />
          <div role="group" aria-label="What to explore" className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                type="button"
                aria-pressed={view === v.key}
                onClick={() => setParam('view', v.key === 'all' ? null : v.key)}
                className={cn(
                  'shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  view === v.key
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground'
                )}
              >
                {v.label}
              </button>
            ))}
          </div>
        </div>

        {!query && (
          <>
            {/* Your fandoms */}
            {view !== 'artists' && view !== 'brands' && (
              <section aria-label="Your fandoms" className="space-y-3">
                <div className="flex items-end justify-between">
                  <h2 className="text-lg font-semibold md:text-xl">Your fandoms</h2>
                  {activeBrand && (
                    <button
                      type="button"
                      onClick={() => setParam('brand', null)}
                      className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear filter
                    </button>
                  )}
                </div>
                <FandomRow
                  brands={brands}
                  selected={brandSlug}
                  onSelect={(slug) => setParam('brand', slug)}
                  loading={brandsLoading}
                />
                {activeBrand && (
                  <p className="text-sm text-muted-foreground">
                    Showing contests and fan art from <span className="font-medium text-foreground">{activeBrand.name}</span>.{' '}
                    <Link href={`/brand/${activeBrand.slug}`} className="font-medium text-accent-foreground hover:underline">
                      Visit brand page
                    </Link>
                  </p>
                )}
              </section>
            )}

            {nothingAtAll && (
              <EmptyState
                title={activeBrand ? `Nothing from ${activeBrand.name} yet` : 'Fresh contests are on the way'}
                description={
                  activeBrand
                    ? 'Follow them to hear first when their next contest opens.'
                    : 'Brands are lining up their next official fan art contests. Check back soon.'
                }
                actionLabel={activeBrand ? 'Show everything' : 'See past contests'}
                actionLink={activeBrand ? '/explore' : '/explore/contests'}
              />
            )}

            {show('contests') && (
              <ExploreRail
                title="Closing soon"
                subtitle="Open contests, nearest deadline first"
                href="/explore/contests"
                loading={liveLoading || waitingForBrand}
                isEmpty={!open.length}
                skeleton={repeat(4, <ContestCardSkeleton />)}
              >
                {open.slice(0, RAIL).map((c) => (
                  <RailItem key={c.id}>
                    <ContestCard contest={c} brand={brandFor(c)} />
                  </RailItem>
                ))}
              </ExploreRail>
            )}

            {show('art') && (
              <ExploreRail
                title={needAllTime ? 'Most-loved fan art' : 'Trending fan art'}
                subtitle={needAllTime ? 'All-time favourites from the community' : 'Most favourited in the last 30 days'}
                href="/gallery"
                loading={trendingLoading || (needAllTime && trendingAllLoading) || waitingForBrand}
                isEmpty={!trending.length}
                skeleton={repeat(6, <ArtworkCardSkeleton />)}
              >
                {trending.map((a) => (
                  <RailItem key={a.id}>
                    <ArtworkCard artwork={a} />
                  </RailItem>
                ))}
              </ExploreRail>
            )}

            {show('contests') && (upcoming.length > 0 || publishedLoading) && (
              <section aria-labelledby="coming-up" className="space-y-3">
                <div className="flex items-end justify-between">
                  <div>
                    <h2 id="coming-up" className="text-lg font-semibold md:text-xl">
                      Coming up
                    </h2>
                    <p className="text-sm text-muted-foreground">Get a notification the moment these open</p>
                  </div>
                  <Link href="/explore/contests" className="text-sm font-medium text-accent-foreground hover:underline">
                    All contests
                  </Link>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {upcoming.map((c) => (
                    <UpcomingRow key={c.id} contest={c} brand={brandFor(c)} interested={interested.has(c.id)} />
                  ))}
                </div>
              </section>
            )}

            {show('art') && (
              <ExploreRail
                title="Fresh fan art"
                subtitle="Newly approved by brands"
                href="/gallery"
                loading={freshLoading || waitingForBrand}
                isEmpty={!fresh.length}
                skeleton={repeat(6, <ArtworkCardSkeleton />)}
              >
                {fresh.map((a) => (
                  <RailItem key={a.id}>
                    <ArtworkCard artwork={a} />
                  </RailItem>
                ))}
              </ExploreRail>
            )}

            {show('artists') && !brandSlug && (
              <ExploreRail
                title="Rising artists"
                subtitle="Creators making official fan art on MOD"
                href="/explore/artists"
                loading={artistsLoading}
                isEmpty={!artists.length}
                skeleton={repeat(7, <ArtistCardSkeleton />)}
              >
                {artists.map((a) => (
                  <RailItem key={a.id}>
                    <ArtistCard artist={a} />
                  </RailItem>
                ))}
              </ExploreRail>
            )}

            {show('brands') && !brandSlug && (
              <ExploreRail
                title="Popular brands"
                subtitle="Follow to see their contests first"
                href="/explore/brands"
                loading={brandsLoading}
                isEmpty={!brands.length}
                skeleton={repeat(5, <BrandCardSkeleton />)}
              >
                {brands.slice(0, RAIL).map((b) => (
                  <RailItem key={b.id}>
                    <BrandCard brand={b} />
                  </RailItem>
                ))}
              </ExploreRail>
            )}

            {show('contests') && (
              <ExploreRail
                title="Winners announced"
                subtitle="See the fan art brands picked"
                href="/explore/contests"
                loading={completedLoading || waitingForBrand}
                isEmpty={!winners.length}
                skeleton={repeat(3, <ContestCardSkeleton />)}
              >
                {winners.map((c) => (
                  <RailItem key={c.id}>
                    <WinnerCard contest={c} brand={brandFor(c)} />
                  </RailItem>
                ))}
              </ExploreRail>
            )}

            {/* For brands: the business side of discovery */}
            {view === 'all' && !brandSlug && (
              <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border bg-primary-subtle p-6 md:flex-row md:items-center">
                <div className="flex items-start gap-3">
                  <Megaphone className="mt-0.5 h-6 w-6 shrink-0 text-accent-foreground" aria-hidden="true" />
                  <div>
                    <h2 className="font-semibold">Run an official fan art contest</h2>
                    <p className="text-sm text-muted-foreground">
                      Turn your fans' art into licensed, brand-approved designs.
                    </p>
                  </div>
                </div>
                <Button asChild className="rounded-full">
                  <Link href="/for-brands">
                    For brands <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
