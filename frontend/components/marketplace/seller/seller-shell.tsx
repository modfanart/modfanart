'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Clock, Lock, Store, XCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/use-toast';
import { StatusBadge } from '@/components/marketplace/status-badge';
import { useActiveBrand } from '@/hooks/use-active-brand';
import { useAuth } from '@/store/AuthContext';
import {
  getApiErrorMessage,
  useApplyAsSellerMutation,
  useGetMySellerProfileQuery,
} from '@/services/api/marketplaceApi';
import { SELLER_STATUS } from '@/lib/marketplace/format';
import { canManageBrandStore, isBrandRole } from '@/lib/marketplace/roles';
import { cn } from '@/lib/utils';

export interface SellerContext {
  /** Dashboard root - always /dashboard now (role comes from the session) */
  basePath: string;
  /** Set for brand accounts: products are listed under this brand. */
  brandId: string | null;
}

export function useSellerContext(basePath: string): SellerContext {
  const { user } = useAuth();

  // A brand manager can run several brands: listings go under the brand
  // picked in the dashboard sidebar (it used to be the /brand-manager/<slug>
  // URL segment).
  const { brand } = useActiveBrand();
  const brandId = isBrandRole(user?.role?.name) ? (brand?.id ?? null) : null;

  return { basePath, brandId };
}

const TABS = [
  { label: 'Overview', path: '' },
  { label: 'Products', path: '/products' },
  { label: 'Orders', path: '/orders' },
  { label: 'Payouts', path: '/payouts' },
];

// Wraps every seller page: tab bar + the seller-eligibility gate.
//  - Brand accounts sell as the brand (the backend checks brand access).
//  - Individual creators need an approved seller_profile first.
export function SellerShell({
  basePath,
  title,
  actions,
  children,
}: {
  basePath: string;
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const pathname = usePathname();
  const storeBase = `${basePath}/store`;
  const brandSeller = isBrandRole(user?.role?.name);

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Store className="h-6 w-6" /> {title}
        </h1>
        {actions}
      </div>

      <nav className="flex gap-1 overflow-x-auto border-b" aria-label="Store sections">
        {TABS.map((t) => {
          const href = `${storeBase}${t.path}`;
          // Sellers' store overview is also rendered at /dashboard itself; the
          // Overview tab was never highlighted there.
          const active =
            t.path === '' ? pathname === href || pathname === basePath : pathname.startsWith(href);

          return (
            <Link
              key={t.label}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                '-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors',
                active
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      {brandSeller ? <BrandStoreGate>{children}</BrandStoreGate> : <ProfileGate>{children}</ProfileGate>}
    </div>
  );
}

// Brand accounts sell as the brand, but the merch API only lets owners and
// managers do that, and only for a verified brand. Editors/members and
// brands still in verification used to fall through to the individual
// seller application, which is the wrong flow for them.
function BrandStoreGate({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { brand } = useActiveBrand();

  if (!brand) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-warning-strong" aria-hidden="true" />
            Brand verification pending
          </CardTitle>
          <CardDescription>
            The store opens once your brand is verified. You can check the status on your dashboard.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link href="/dashboard">Check verification status</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!canManageBrandStore(user?.role?.name)) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            Store access is limited to owners and managers
          </CardTitle>
          <CardDescription>
            Ask an owner or manager of {brand.name} to change your role if you need to list
            products or ship orders.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return <>{children}</>;
}

function ProfileGate({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const { user } = useAuth();
  const { data: profile, isLoading } = useGetMySellerProfileQuery();
  const [apply, { isLoading: applying }] = useApplyAsSellerMutation();
  const [name, setName] = useState('');

  if (isLoading)
    return (
      <div className="space-y-4" role="status" aria-label="Loading your seller profile">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );

  if (profile?.status === 'approved') return <>{children}</>;

  if (profile) {
    const rejected = profile.status === 'rejected' || profile.status === 'suspended';

    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {rejected ? <XCircle className="h-5 w-5 text-destructive-strong" /> : <Clock className="h-5 w-5 text-warning-strong" />}
            Seller application
            <StatusBadge map={SELLER_STATUS} status={profile.status} />
          </CardTitle>
          <CardDescription>
            {rejected
              ? 'Your seller access is not active.'
              : "We're reviewing your application — you'll be able to list merch as soon as it's approved."}
          </CardDescription>
        </CardHeader>
        {profile.notes && (
          <CardContent>
            <p className="rounded-md bg-muted p-3 text-sm">
              <span className="font-medium">Note from the team: </span>
              {profile.notes}
            </p>
          </CardContent>
        )}
      </Card>
    );
  }

  return (
    <Card className="max-w-xl">
      <CardHeader>
        <CardTitle>Start selling merch</CardTitle>
        <CardDescription>
          Choose a public seller name. Our team reviews every new seller before listings go live.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await apply({ display_name: name.trim() }).unwrap();
              toast({ title: 'Application submitted' });
            } catch (err) {
              toast({
                title: "Couldn't submit",
                description: getApiErrorMessage(err),
                variant: 'destructive',
              });
            }
          }}
        >
          <div>
            <Label htmlFor="seller-name">Seller name</Label>
            <Input
              id="seller-name"
              className="mt-1"
              required
              placeholder={user?.username ?? 'Your studio name'}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={applying || !name.trim()}>
            {applying ? 'Submitting…' : 'Apply to sell'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
