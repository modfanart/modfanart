'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Flame, Heart, Loader2, Search, Sparkles, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/empty-state';
import { cn } from '@/lib/utils';
import { useGetArtworksQuery, type ArtworkListItem } from '@/services/api/artworkApi';
import { useGetAllCategoriesQuery } from '@/services/api/categoriesApi';
import { useGetAllBrandsQuery } from '@/services/api/brands';
import { FandomRow } from '@/components/explore/fandom-row';

/**
 * Gallery — browse official fan art, Moctale-style:
 * search, Trending/Newest, real category chips, a brand filter row, and a
 * uniform poster grid that keeps loading as you scroll.
 * Every filter is in the URL (?q=&sort=&category=&brand=&tag=), so links from
 * artwork and contest pages land on the right view.
 *
 * (The old filters matched hard-coded words in titles — "hulk", "batman" —
 * instead of using the categories in the database, and only 30 pieces ever
 * loaded.)
 */

const PAGE_SIZE = 24;
type Sort = 'popular' | 'newest';

export default function GalleryPage() {
  return (
    <Suspense fallback={null}>
      <GalleryInner />
    </Suspense>
  );
}

function GalleryInner() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const sort: Sort = params.get('sort') === 'newest' ? 'newest' : 'popular';
  const category = params.get('category');
  const brand = params.get('brand');
  const tag = params.get('tag');
  const q = params.get('q') ?? '';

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

  // Search box: type freely, URL updates after a pause.
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);
  useEffect(() => {
    if (draft.trim() === q) return;
    const t = setTimeout(() => setParams({ q: draft.trim() || null }), 350);
    return () => clearTimeout(t);
  }, [draft, q, setParams]);

  const { data: catData, isLoading: catLoading } = useGetAllCategoriesQuery();
  const categories = (catData?.categories ?? [])
    .filter((c) => c.is_active !== false && !c.parent_id)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name));

  const { data: brandData, isLoading: brandLoading } = useGetAllBrandsQuery({
    limit: 20,
    offset: 0,
    sortBy: 'followers_count',
    sortOrder: 'desc',
    status: 'active',
  });
  const brands = brandData?.brands ?? [];
  const activeBrand = brands.find((b) => b.slug === brand || b.id === brand);
  const activeCategory = categories.find((c) => c.slug === category);

  // Pages: each chunk fetches one page; a new filter resets to one chunk.
  const filterKey = JSON.stringify({ sort, category, brand, tag, q });
  const [pages, setPages] = useState(1);
  const [meta, setMeta] = useState<{ total: number; hasNext: boolean; loading: boolean }>({
    total: 0,
    hasNext: false,
    loading: true,
  });
  useEffect(() => setPages(1), [filterKey]);

  const onLastChunk = useCallback((m: { total: number; hasNext: boolean; loading: boolean }) => setMeta(m), []);

  // Auto-load the next page when the sentinel scrolls into view.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !meta.hasNext || meta.loading) return;
    const io = new IntersectionObserver(
      ([e]) => e?.isIntersecting && setPages((p) => p + 1),
      { rootMargin: '600px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [meta.hasNext, meta.loading, pages]);

  const filters = { sort, category, brand, tag, q };
  const anyFilter = !!(category || brand || tag || q);

  return (
    <div className="container px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold md:text-4xl">Gallery</h1>
          <p className="mt-1 text-muted-foreground">
            Official fan art, approved and licensed by the brands behind it.
          </p>
        </div>
        {!meta.loading && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {meta.total.toLocaleString()} {meta.total === 1 ? 'piece' : 'pieces'}
          </p>
        )}
      </header>

      {/* Filter bar */}
      <div className="sticky top-[var(--nav-h)] z-20 -mx-4 space-y-3 bg-background/95 px-4 py-3 backdrop-blur md:-mx-6 md:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-full border bg-background px-4 focus-within:ring-2 focus-within:ring-ring">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Search the gallery</span>
            <input
              type="search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setDraft('')}
              placeholder="Search titles and descriptions"
              className="h-11 w-full bg-transparent outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {draft && (
              <button type="button" onClick={() => setDraft('')} aria-label="Clear search" className="rounded-full p-1 hover:bg-accent">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </label>
          <div role="group" aria-label="Sort" className="inline-flex rounded-full border p-1">
            {([
              ['popular', 'Trending', Flame],
              ['newest', 'Newest', Sparkles],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                aria-pressed={sort === key}
                onClick={() => setParams({ sort: key === 'popular' ? null : key })}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition',
                  sort === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </div>

        {/* Category chips (real categories) */}
        <div role="group" aria-label="Filter by category" className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {catLoading
            ? Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-8 w-24 shrink-0 rounded-full" />)
            : [{ slug: null as string | null, name: 'All' }, ...categories.map((c) => ({ slug: c.slug, name: c.name }))].map((c) => {
                const on = (c.slug ?? null) === (category ?? null);
                return (
                  <button
                    key={c.slug ?? 'all'}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setParams({ category: c.slug })}
                    className={cn(
                      'shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium transition',
                      on ? 'border-primary bg-primary-subtle text-accent-foreground' : 'text-muted-foreground hover:border-primary/40 hover:text-foreground'
                    )}
                  >
                    {c.name}
                  </button>
                );
              })}
        </div>
      </div>

      {/* Brands */}
      <section aria-label="Filter by brand" className="mt-4">
        <FandomRow
          brands={brands}
          selected={activeBrand?.slug ?? null}
          onSelect={(slug) => setParams({ brand: slug })}
          loading={brandLoading}
        />
      </section>

      {/* Active filters */}
      {anyFilter && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Showing:</span>
          {q && <FilterPill label={`“${q}”`} onClear={() => setParams({ q: null })} />}
          {category && <FilterPill label={activeCategory?.name ?? category} onClear={() => setParams({ category: null })} />}
          {brand && <FilterPill label={activeBrand?.name ?? 'Brand'} onClear={() => setParams({ brand: null })} />}
          {tag && <FilterPill label={`#${tag}`} onClear={() => setParams({ tag: null })} />}
          <button
            type="button"
            onClick={() => setParams({ q: null, category: null, brand: null, tag: null })}
            className="font-medium text-accent-foreground hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Grid */}
      <div className="mt-6 space-y-4">
        {Array.from({ length: pages }).map((_, i) => (
          <GalleryChunk
            key={`${filterKey}-${i}`}
            page={i + 1}
            filters={filters}
            isLast={i === pages - 1}
            onLast={onLastChunk}
          />
        ))}
      </div>

      {!meta.loading && meta.total === 0 && (
        <EmptyState
          title={anyFilter ? 'Nothing matches those filters' : 'The gallery is filling up'}
          description={
            anyFilter
              ? 'Try another category or brand, or clear the filters.'
              : 'Fan art appears here once brands pick contest winners and license their work.'
          }
          actionLabel={anyFilter ? 'Clear filters' : 'See open contests'}
          actionLink={anyFilter ? '/gallery' : '/explore/contests'}
        />
      )}

      <div ref={sentinel} className="flex justify-center py-8">
        {meta.hasNext && (
          <Button variant="outline" className="rounded-full" disabled={meta.loading} onClick={() => setPages((p) => p + 1)}>
            {meta.loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Load more
          </Button>
        )}
      </div>
    </div>
  );
}

function FilterPill({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary-subtle py-1 pl-3 pr-1 text-accent-foreground">
      {label}
      <button type="button" onClick={onClear} aria-label={`Remove filter ${label}`} className="rounded-full p-0.5 hover:bg-primary/20">
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

function GalleryChunk({
  page,
  filters,
  isLast,
  onLast,
}: {
  page: number;
  filters: { sort: Sort; category: string | null; brand: string | null; tag: string | null; q: string };
  isLast: boolean;
  onLast: (m: { total: number; hasNext: boolean; loading: boolean }) => void;
}) {
  const { data, isFetching, isError } = useGetArtworksQuery({
    page,
    limit: PAGE_SIZE,
    sort: filters.sort,
    category: filters.category ?? undefined,
    brand: filters.brand ?? undefined,
    tag: filters.tag ?? undefined,
    search: filters.q || undefined,
  });

  useEffect(() => {
    if (!isLast) return;
    onLast({
      total: data?.pagination?.total ?? 0,
      hasNext: !!data?.pagination?.has_next,
      loading: isFetching,
    });
  }, [isLast, data, isFetching, onLast]);

  if (isError && page === 1) {
    return (
      <div className="rounded-2xl border p-8 text-center">
        <p className="font-medium">The gallery didn't load.</p>
        <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
        <Button className="mt-4 rounded-full" variant="outline" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6" aria-busy={isFetching}>
      {!data && isFetching
        ? Array.from({ length: PAGE_SIZE / 2 }).map((_, i) => (
            <li key={i}>
              <Skeleton className="aspect-[4/5] w-full rounded-xl" />
              <Skeleton className="mt-2 h-4 w-3/4" />
            </li>
          ))
        : (data?.artworks ?? []).map((a) => <GalleryTile key={a.id} artwork={a} />)}
    </ul>
  );
}

function GalleryTile({ artwork }: { artwork: ArtworkListItem }) {
  const src = artwork.thumbnail_url || artwork.file_url;
  return (
    <li>
      <Link href={`/artwork/${artwork.id}`} className="group block focus-visible:outline-none">
        <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-muted ring-offset-2 group-focus-visible:ring-2 group-focus-visible:ring-ring">
          {src && (
            <img
              src={src}
              alt={artwork.title}
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.05]"
            />
          )}
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-full bg-background/90 px-2 py-0.5 text-xs font-medium backdrop-blur">
            <Heart className="h-3 w-3 text-primary" aria-hidden="true" />
            {(artwork.favorites_count ?? 0).toLocaleString()}
            <span className="sr-only">favourites</span>
          </span>
        </div>
        <p className="mt-2 line-clamp-1 text-sm font-medium group-hover:underline">{artwork.title}</p>
        {artwork.creator?.username && (
          <p className="line-clamp-1 text-xs text-muted-foreground">@{artwork.creator.username}</p>
        )}
      </Link>
    </li>
  );
}
