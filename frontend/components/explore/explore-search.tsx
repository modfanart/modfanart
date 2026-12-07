'use client';
import { artistHref } from '@/lib/links';

import { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { Loader2, Search, X } from 'lucide-react';

import { useLazyGlobalSearchQuery } from '@/services/api/searchApi';
import type { SearchResultItem } from '@/services/api/features/searchTypes';

const TYPE_LABEL: Record<string, string> = {
  contest: 'Contests',
  artwork: 'Fan art',
  user: 'Artists',
  brand: 'Brands',
  category: 'Categories',
  tag: 'Tags',
};
const ORDER = ['contest', 'artwork', 'user', 'brand', 'category', 'tag'];

/** Same routes as the header search (components/layouts/search-modal.tsx). */
function hrefFor(item: SearchResultItem) {
  const key = encodeURIComponent((item.slug as string) || item.id);
  switch (item.type) {
    case 'artwork':
      return `/artwork/${item.id}`;
    case 'user':
      return artistHref((item.slug as string) || item.title);
    case 'brand':
      return `/brand/${key}`;
    case 'contest':
      return `/contest/${key}`;
    case 'category':
      return `/category/${key}`;
    case 'tag':
      return `/gallery?tag=${key}`;
    default:
      return '/explore';
  }
}

/**
 * Inline search: results appear under the box as you type (debounced),
 * grouped by type. Esc clears.
 */
export function ExploreSearch({ initial = '', onQueryChange }: { initial?: string; onQueryChange?: (q: string) => void }) {
  const [q, setQ] = useState(initial);
  const [trigger, { data, isFetching, isError }] = useLazyGlobalSearchQuery();
  const listId = useId();
  const term = q.trim();

  useEffect(() => {
    onQueryChange?.(term);
    if (term.length < 2) return;
    const t = setTimeout(() => trigger({ q: term, limit: 24 }), 250);
    return () => clearTimeout(t);
  }, [term, trigger, onQueryChange]);

  const groups = new Map<string, SearchResultItem[]>();
  for (const r of data?.results ?? []) {
    if (!groups.has(r.type)) groups.set(r.type, []);
    groups.get(r.type)!.push(r);
  }
  const showPanel = term.length >= 2;

  return (
    <div className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">
        Search contests, fan art, artists and brands
      </label>
      <div className="flex items-center gap-2 rounded-full border bg-background px-4 shadow-sm focus-within:ring-2 focus-within:ring-ring">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          id={`${listId}-input`}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setQ('')}
          placeholder="Search contests, fan art, artists, brands"
          autoComplete="off"
          aria-controls={showPanel ? listId : undefined}
          className="h-12 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {isFetching && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />}
        {q && (
          <button
            type="button"
            onClick={() => setQ('')}
            aria-label="Clear search"
            className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {showPanel && (
        <div id={listId} aria-live="polite" className="mt-3 rounded-2xl border bg-card p-4">
          {isError ? (
            <p className="text-sm text-destructive-strong">Search isn't working right now. Try again in a moment.</p>
          ) : !isFetching && groups.size === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nothing matches “{term}”. Try a brand, character or artist name.
            </p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              {ORDER.filter((t) => groups.has(t)).map((t) => (
                <div key={t}>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {TYPE_LABEL[t] ?? t}
                  </h3>
                  <ul className="space-y-1">
                    {groups.get(t)!.slice(0, 5).map((item) => (
                      <li key={`${item.type}-${item.id}`}>
                        <Link
                          href={hrefFor(item)}
                          className="flex items-center gap-3 rounded-lg p-2 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                        >
                          <span className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-muted">
                            {item.image && (
                              <img src={item.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="line-clamp-1 text-sm font-medium">{item.title}</span>
                            {item.subtitle && (
                              <span className="line-clamp-1 text-xs text-muted-foreground">{item.subtitle}</span>
                            )}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
