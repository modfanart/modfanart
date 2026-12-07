'use client';

// /settings - account settings plus orders and addresses (which used to be
// separate pages under /marketplace). The section comes from the query
// string; see lib/settings-url.ts for the scheme:
//   /settings · ?account · ?notifications · ?orders[=<id>] · ?addresses[=new|<id>]

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { LucideIcon } from 'lucide-react';
import { Bell, MapPin, Package, ShieldCheck, UserCircle } from 'lucide-react';

import AccountSection from '@/components/settings/AccountSection';
import AddressesSection from '@/components/settings/AddressesSection';
import NotificationsSection from '@/components/settings/NotificationsSection';
import OrdersSection from '@/components/settings/OrdersSection';
import ProfileSection from '@/components/settings/ProfileSection';
import { Skeleton } from '@/components/ui/skeleton';
import {
  needsCanonicalRewrite,
  parseSettingsQuery,
  settingsHref,
  type SettingsSection,
} from '@/lib/settings-url';
import { cn } from '@/lib/utils';

const SECTIONS: Record<SettingsSection, { label: string; title: string; description: string; icon: LucideIcon }> = {
  profile: {
    label: 'Profile',
    title: 'Profile',
    description: 'Your public name, bio and links.',
    icon: UserCircle,
  },
  account: {
    label: 'Account',
    title: 'Account',
    description: 'Email, password and account controls.',
    icon: ShieldCheck,
  },
  notifications: {
    label: 'Notifications',
    title: 'Notifications',
    description: 'Choose what we email and notify you about.',
    icon: Bell,
  },
  orders: {
    label: 'Orders',
    title: 'Orders',
    description: 'Track shipments, download licences and leave reviews.',
    icon: Package,
  },
  addresses: {
    label: 'Addresses',
    title: 'Addresses',
    description: 'Where we send your merch.',
    icon: MapPin,
  },
};

const GROUPS: { label: string; items: SettingsSection[] }[] = [
  { label: 'Account', items: ['profile', 'account', 'notifications'] },
  { label: 'Shopping', items: ['orders', 'addresses'] },
];

export default function SettingsPage() {
  return (
    // useSearchParams needs a Suspense boundary in Next 15.
    <Suspense fallback={<SettingsSkeleton />}>
      <Settings />
    </Suspense>
  );
}

function Settings() {
  const router = useRouter();
  const params = useSearchParams();
  const loc = parseSettingsQuery(params);
  const meta = SECTIONS[loc.section];

  // ?address, ?profile or the old ?tab=orders -> canonical URL.
  useEffect(() => {
    const l = parseSettingsQuery(params);
    if (needsCanonicalRewrite(params, l)) router.replace(settingsHref(l.section, l.value), { scroll: false });
  }, [params, router]);

  // Orders and addresses bring their own cards; form sections sit in one.
  const framed = loc.section !== 'orders' && loc.section !== 'addresses';

  return (
    <div className="container mx-auto py-6 md:py-10">
      <div className="flex flex-col gap-6 md:flex-row md:gap-10">
        <aside className="w-full shrink-0 md:w-64 lg:w-72">
          <nav
            aria-label="Settings"
            className="sticky top-[calc(var(--nav-h)+1.5rem)] rounded-xl border bg-card/80 p-3 shadow-sm backdrop-blur-sm"
          >
            {/* Mobile: one scrollable row. Desktop: grouped list. */}
            <ul className="flex gap-1.5 overflow-x-auto md:hidden">
              {GROUPS.flatMap((g) => g.items).map((id) => (
                <li key={id}>
                  <NavLink id={id} active={loc.section === id} />
                </li>
              ))}
            </ul>
            <div className="hidden space-y-4 md:block">
              {GROUPS.map((g) => (
                <div key={g.label}>
                  <p className="px-3 pb-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    {g.label}
                  </p>
                  <ul className="space-y-1">
                    {g.items.map((id) => (
                      <li key={id}>
                        <NavLink id={id} active={loc.section === id} />
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
        </aside>

        <main className="min-w-0 flex-1 space-y-6">
          <header>
            <h1 className="text-3xl font-bold tracking-tight">{meta.title}</h1>
            <p className="mt-1.5 text-muted-foreground">{meta.description}</p>
          </header>

          <div className={cn(framed && 'rounded-xl border bg-card p-6 shadow-sm')}>
            {loc.section === 'profile' && <ProfileSection />}
            {loc.section === 'account' && <AccountSection />}
            {loc.section === 'notifications' && <NotificationsSection />}
            {loc.section === 'orders' && <OrdersSection orderId={loc.value} />}
            {loc.section === 'addresses' && <AddressesSection value={loc.value} />}
          </div>
        </main>
      </div>
    </div>
  );
}

function NavLink({ id, active }: { id: SettingsSection; active: boolean }) {
  const { label, icon: Icon } = SECTIONS[id];
  return (
    <Link
      href={settingsHref(id)}
      scroll={false}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        active ? 'bg-primary-subtle text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
      )}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
      {label}
    </Link>
  );
}

function SettingsSkeleton() {
  return (
    <div className="container mx-auto flex flex-col gap-6 py-6 md:flex-row md:gap-10 md:py-10">
      <Skeleton className="h-48 w-full md:w-64 lg:w-72" />
      <div className="flex-1 space-y-4">
        <Skeleton className="h-9 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
