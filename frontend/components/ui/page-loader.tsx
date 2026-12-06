import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Loading placeholder for a page or panel. Replaces bare "Loading..." text so
 * the layout doesn't jump when content arrives, and screen readers hear one
 * "Loading" announcement instead of nothing.
 *
 * variant="list"  — heading + rows (tables, queues, settings)
 * variant="cards" — heading + card grid (dashboards, galleries)
 */
export function PageLoader({
  variant = 'list',
  label = 'Loading',
  className,
}: {
  variant?: 'list' | 'cards';
  label?: string;
  className?: string;
}) {
  return (
    <div role="status" aria-live="polite" className={cn('w-full space-y-4 p-6', className)}>
      <span className="sr-only">{label}…</span>
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
      {variant === 'cards' ? (
        <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="space-y-3 pt-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      )}
    </div>
  );
}
