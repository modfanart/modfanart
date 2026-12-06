'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu } from 'lucide-react';

import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { InstallAppButton } from '@/components/pwa/install-app';
import { cn } from '@/lib/utils';
import { isNavActive } from '@/lib/nav-active';
import { PUBLIC_LINKS, type NavItem } from '@/lib/nav-config';
import { LauncherGrid } from './app-launcher';

/**
 * Signed-out phone menu: the main links (with icons), then every section of
 * MOD as launcher tiles, then log in / sign up.
 */
export function MobileMenu({ links = PUBLIC_LINKS }: { links?: NavItem[] }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname() ?? '';
  const hrefs = links.map((l) => l.href);
  const close = () => setOpen(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <button
          type="button"
          className="rounded-full bg-background/90 p-2 backdrop-blur"
          aria-label="Open menu"
        >
          <Menu className="h-6 w-6" aria-hidden="true" />
        </button>
      </SheetTrigger>

      <SheetContent side="left" className="flex w-[300px] flex-col overflow-y-auto">
        <SheetTitle className="sr-only">Main menu</SheetTitle>

        <nav className="mt-6 flex flex-col gap-1" aria-label="Main">
          {links.map(({ label, href, icon: Icon }) => {
            const active = isNavActive(pathname, href, hrefs);
            return (
              <Link
                key={href}
                href={href}
                onClick={close}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-3 text-base font-medium transition',
                  active ? 'bg-primary-subtle text-accent-foreground' : 'hover:bg-accent hover:text-accent-foreground'
                )}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-6 border-t pt-5">
          <p className="mb-3 text-sm font-semibold">Browse</p>
          <LauncherGrid compact onNavigate={close} />
        </div>

        <div className="mt-auto flex flex-col gap-2 pb-2 pt-6">
          <InstallAppButton />
          <Button variant="outline" className="w-full" asChild>
            <Link href="/login" onClick={close}>
              Log in
            </Link>
          </Button>
          <Button className="w-full" asChild>
            <Link href="/signup" onClick={close}>
              Sign up
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
