'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { isNavActive } from '@/lib/nav-active';
import { LAUNCHER_GROUPS, LAUNCHER_ICON as GridIcon } from '@/lib/nav-config';

/**
 * App launcher: one button that opens every section of MOD as a grid of
 * tiles (Explore, Contests, Gallery, Categories, Artists, Brands …), grouped
 * by what you came to do. A dropdown on desktop, a bottom drawer on phones.
 * Takes the place of the old "Dashboard" button, which now lives in the
 * account menu.
 */
export function AppLauncher({ className }: { className?: string }) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  const trigger = (
    <button
      type="button"
      aria-label="All pages"
      aria-haspopup="dialog"
      aria-expanded={open}
      className={cn(
        'flex h-10 w-10 items-center justify-center rounded-full border border-border/60 bg-background/90 text-foreground backdrop-blur transition hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        open && 'bg-accent text-accent-foreground',
        className
      )}
    >
      <GridIcon className="h-5 w-5" aria-hidden="true" />
    </button>
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="bottom" className="max-h-[85vh] overflow-y-auto rounded-t-2xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-muted" aria-hidden="true" />
          <SheetTitle className="text-lg">Browse MOD</SheetTitle>
          <SheetDescription className="sr-only">Every section of MOD</SheetDescription>
          <LauncherGrid onNavigate={() => setOpen(false)} className="mt-4" />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="w-[min(620px,calc(100vw-2rem))] rounded-2xl p-5">
        <p className="mb-3 text-sm font-semibold">Browse MOD</p>
        <LauncherGrid onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

/** The grouped tiles. Also used inside the signed-out mobile menu. */
export function LauncherGrid({
  onNavigate,
  className,
  compact = false,
}: {
  onNavigate?: () => void;
  className?: string;
  /** Smaller tiles without descriptions (mobile menu). */
  compact?: boolean;
}) {
  const pathname = usePathname() ?? '';
  const allHrefs = LAUNCHER_GROUPS.flatMap((g) => g.items.map((i) => i.href));

  return (
    <nav aria-label="All pages" className={cn('space-y-5', className)}>
      {LAUNCHER_GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{group.title}</h3>
          <ul className={cn('grid gap-2', compact ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4')}>
            {group.items.map((item) => {
              const active = isNavActive(pathname, item.href, allHrefs);
              const Icon = item.icon;
              return (
                <li key={`${group.title}-${item.href}`}>
                  <Link
                    href={item.href}
                    onClick={() => onNavigate?.()}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group flex h-full flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'border-primary/40 bg-primary-subtle'
                        : 'border-transparent hover:border-border hover:bg-accent/60'
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-10 w-10 items-center justify-center rounded-xl transition',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-primary-subtle text-accent-foreground group-hover:bg-primary group-hover:text-primary-foreground'
                      )}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="text-sm font-medium leading-tight">{item.label}</span>
                    {!compact && item.description && (
                      <span className="hidden text-xs leading-snug text-muted-foreground sm:block">{item.description}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}