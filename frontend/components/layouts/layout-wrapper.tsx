'use client';

import { usePathname } from 'next/navigation';
import MainNav from './main-nav-new';
import { SiteFooter } from './site-footer';
import { AccountStanding } from './account-standing';
import { useAuth } from '@/store/AuthContext';
import { cn } from '@/lib/utils';

import type React from 'react';

interface LayoutWrapperProps {
  children: React.ReactNode;
}

/** Pages whose hero image is meant to run under the transparent top nav. */
const OVERLAY_HERO_PATHS = ['/', '/for-artists', '/for-brands', '/about'];

export function LayoutWrapper({ children }: LayoutWrapperProps) {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  // Pages that render their own chrome (dashboard shell, auth screens).
  const isDashboardPath =
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/judge/invite') ||
    pathname?.startsWith('/login') ||
    pathname?.startsWith('/signup') ||
    pathname?.startsWith('/forgot-password') ||
    pathname?.startsWith('/verify-account');

  // MainNav renders a fixed bottom bar on mobile for signed-in users; reserve
  // its height (plus the iOS home-indicator inset) so it never covers the
  // footer or the last row of content.
  const hasBottomNav = !isDashboardPath && !!user && !loading;

  // N3: the top nav is fixed, so it takes no space. Pages used to guess their
  // own top padding (pt-24, pt-28, mt-16 or nothing — and "nothing" put the
  // first line under the nav). Now the wrapper reserves the nav height
  // everywhere except full-bleed hero pages designed to sit under it.
  // Contest and artwork pages open on a dark full-width hero that pads itself
  // past the nav (pt-[calc(var(--nav-h)+…)]), so they also sit under it.
  const heroUnderNav =
    OVERLAY_HERO_PATHS.includes(pathname ?? '') ||
    (pathname ?? '').startsWith('/contest/') ||
    (pathname ?? '').startsWith('/brand/') ||
    // Artist profiles share the brand page's dark hero.
    /^\/artist\/[^/]+$/.test(pathname ?? '') ||
    /^\/artwork\/[^/]+$/.test(pathname ?? '');
  const reserveNavSpace = !isDashboardPath && !heroUnderNav;

  return (
    <div
      className={cn(
        'flex flex-col flex-1',
        hasBottomNav && 'pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0',
        reserveNavSpace && 'pt-[var(--nav-h)]'
      )}
    >
      {!isDashboardPath && <MainNav />}
      {children}
      {!isDashboardPath && <SiteFooter />}
      {/* Email-verification banner / terms prompt for signed-in users */}
      <AccountStanding />
    </div>
  );
}
