'use client';

import { User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { useAuth } from '@/store/AuthContext';

import { SearchModal } from './search-modal';
import { UserNav } from '../users/user-nav';
import { MobileMenu } from './mobile-menu';
import { MobileBottomNav } from './mobile-bottom-nav';
import { CartButton } from '../marketplace/cart-button';
import { Logo } from '@/components/brand/logo';
import { isNavActive } from '@/lib/nav-active';
import { cn } from '@/lib/utils';
import { NotificationBell } from './notification-dropdown';
import { AppLauncher } from './app-launcher';
import { AUTH_LINKS as authLinks, PUBLIC_LINKS as publicLinks } from '@/lib/nav-config';

export default function MainNav() {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  const isAuthenticated = !!user && !loading;

  const links = isAuthenticated ? authLinks : publicLinks;
  const linkHrefs = links.map((l) => l.href);

  // The bar is fixed over page content; give it a surface once the page scrolls
  // so the logo and icons stay legible.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <>
      <nav
        aria-label="Main"
        className={cn(
          'fixed top-0 left-0 w-full z-50 flex items-center justify-between px-4 md:px-8 py-4 transition-colors',
          scrolled && 'bg-background/85 backdrop-blur border-b border-border/60'
        )}
      >
        {/* Logo */}
        {/* Sits on a light pill so the dark wordmark reads over photo heroes too */}
        <Link
          href="/"
          aria-label="MOD home"
          className="flex items-center rounded-full bg-background/90 backdrop-blur px-4 py-2"
        >
          <Logo priority className="h-6 w-auto" />
        </Link>

        {/* Center Nav */}
        {/* lg+ only: with icons the links need the width; below lg the app launcher
            gives access to every page. */}
        <div className="hidden lg:flex absolute left-1/2 -translate-x-1/2 bg-background/90 backdrop-blur rounded-full px-2 py-1.5 items-center gap-1 text-sm font-medium border border-border/60">
          {links.map(({ label, href, icon: Icon }) => {
            const isActive = isNavActive(pathname ?? '', href, linkHrefs);

            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 transition-colors',
                  isActive
                    ? 'bg-primary-subtle text-accent-foreground font-semibold'
                    : 'text-foreground hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </div>

        {/* Right Side (tighter on phones: search, cart, launcher, bell, avatar) */}
        <div className="flex items-center gap-2 md:gap-3">
          <SearchModal />
          <CartButton />

          {loading ? (
            <>
              <div
                className="h-9 w-9 rounded-full bg-muted animate-pulse"
                role="status"
                aria-label="Loading account"
              />
              {/* TECH-01: keep navigation reachable on mobile while auth resolves */}
              <div className="md:hidden">
                <MobileMenu links={publicLinks} />
              </div>
            </>
          ) : isAuthenticated ? (
            <>
              {/* App launcher took the Dashboard button's place; Dashboard is
                  now the first item in the account menu. */}
              <AppLauncher />
              <NotificationBell className="bg-background/90 backdrop-blur" />
              <UserNav />
            </>
          ) : (
            <>
              <div className="hidden md:flex items-center gap-3">
                {/* Phones get the launcher's pages inside the ☰ menu instead. */}
                <AppLauncher />
                <Link
                  href="/login"
                  aria-label="Log in"
                  className="bg-background/90 backdrop-blur rounded-full w-10 h-10 flex items-center justify-center hover:bg-background transition"
                >
                  <User size={18} className="text-foreground" aria-hidden="true" />
                </Link>

                <Link
                  href="/signup"
                  className="bg-primary text-primary-foreground rounded-full px-4 h-10 inline-flex items-center text-sm font-medium hover:opacity-90 transition"
                >
                  Sign Up
                </Link>
              </div>

              <div className="md:hidden">
                <MobileMenu links={publicLinks} />
              </div>
            </>
          )}
        </div>
      </nav>

      {isAuthenticated && <MobileBottomNav />}
    </>
  );
}
