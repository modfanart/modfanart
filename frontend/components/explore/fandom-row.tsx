'use client';

import { Check } from 'lucide-react';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import type { BrandLite } from './explore-cards';

/**
 * "Your fandoms": brand logos as filter toggles, the MOD take on Moctale's
 * filter-by-streaming-service row. Picking one narrows every contest and
 * fan-art row on the page to that brand.
 */
export function FandomRow({
  brands,
  selected,
  onSelect,
  loading,
}: {
  brands: BrandLite[];
  selected: string | null;
  onSelect: (slug: string | null) => void;
  loading: boolean;
}) {
  if (!loading && brands.length === 0) return null;

  return (
    <div role="group" aria-label="Filter by brand" className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0 [&::-webkit-scrollbar]:hidden">
      {loading ? (
        Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex shrink-0 flex-col items-center gap-1.5">
            <Skeleton className="h-14 w-14 rounded-full" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))
      ) : (
        <>
          <FandomButton label="All" active={!selected} onClick={() => onSelect(null)}>
            <span className="text-sm font-semibold">All</span>
          </FandomButton>
          {brands.map((b) => (
            <FandomButton
              key={b.id}
              label={b.name}
              active={selected === b.slug}
              onClick={() => onSelect(selected === b.slug ? null : b.slug)}
            >
              {b.logo_url ? (
                <img src={b.logo_url} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="text-sm font-semibold">{b.name.slice(0, 2).toUpperCase()}</span>
              )}
            </FandomButton>
          ))}
        </>
      )}
    </div>
  );
}

function FandomButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="group flex w-16 shrink-0 flex-col items-center gap-1.5 focus-visible:outline-none"
    >
      <span
        className={cn(
          'relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 bg-primary-subtle text-accent-foreground transition group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2',
          active ? 'border-primary' : 'border-transparent group-hover:border-primary/40'
        )}
      >
        {children}
        {active && label !== 'All' && (
          <span className="absolute inset-0 flex items-center justify-center bg-primary/50">
            <Check className="h-5 w-5 text-primary-foreground" aria-hidden="true" />
          </span>
        )}
      </span>
      <span className={cn('line-clamp-1 w-full text-center text-xs', active ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
        {label}
      </span>
    </button>
  );
}
