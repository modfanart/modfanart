'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Trophy, Image, Layers, ShoppingBag } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isNavActive } from '@/lib/nav-active';

const items = [
  { href: '/explore', icon: Home, label: 'Explore' },
  { href: '/explore/contests', icon: Trophy, label: 'Contests' },
  // was /gallery/featured, which has no page (404)
  { href: '/gallery', icon: Image, label: 'Gallery' },
  { href: '/collections', icon: Layers, label: 'Collections' },
  { href: '/marketplace', icon: ShoppingBag, label: 'Shop' },
];

/** Height of the bar, excluding the iOS home-indicator inset. Keep in sync with
 *  the bottom padding LayoutWrapper adds (pb-16). */
export const MOBILE_BOTTOM_NAV_HEIGHT = 'h-16';

export function MobileBottomNav() {
  const pathname = usePathname() ?? '';
  const hrefs = items.map((i) => i.href);

  return (
    <nav
      aria-label="Primary"
      className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className={cn('flex justify-around items-center', MOBILE_BOTTOM_NAV_HEIGHT)}>
        {items.map((item) => {
          const Icon = item.icon;
          const active = isNavActive(pathname, item.href, hrefs);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex flex-1 flex-col items-center justify-center h-full text-xs',
                active ? 'text-primary font-medium' : 'text-muted-foreground'
              )}
            >
              <Icon className="h-5 w-5 mb-1" aria-hidden="true" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
