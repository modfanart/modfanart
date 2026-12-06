'use client';

// /settings?orders and /settings?orders=<id> (was /marketplace/orders and
// /marketplace/orders/<id>).

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, MapPin, PackageOpen } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { OrderDetail } from '@/components/marketplace/order-detail';
import { ProductImage } from '@/components/marketplace/product-image';
import { RequireAuth } from '@/components/marketplace/require-auth';
import { StatusBadge } from '@/components/marketplace/status-badge';
import { useGetMyOrdersQuery, type Order } from '@/services/api/marketplaceApi';
import { ORDER_STATUS, formatDate, formatMoney } from '@/lib/marketplace/format';
import { settingsHref } from '@/lib/settings-url';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'to_pay' | 'active' | 'done' | 'closed';

const FILTERS: { id: Filter; label: string; match: (o: Order) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'to_pay', label: 'To pay', match: (o) => o.status === 'pending' },
  { id: 'active', label: 'In progress', match: (o) => o.status === 'paid' },
  { id: 'done', label: 'Completed', match: (o) => o.status === 'fulfilled' },
  { id: 'closed', label: 'Refunded / cancelled', match: (o) => ['refunded', 'failed', 'disputed'].includes(o.status) },
];

export default function OrdersSection({ orderId }: { orderId: string | null }) {
  return (
    <RequireAuth message="Sign in to see your orders.">
      {orderId ? <OrderDetail id={orderId} backHref={settingsHref('orders')} /> : <OrdersList />}
    </RequireAuth>
  );
}

function OrdersList() {
  const { data: orders = [], isLoading, isError, refetch } = useGetMyOrdersQuery();
  const [filter, setFilter] = useState<Filter>('all');

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.id, orders.filter(f.match).length])) as Record<Filter, number>,
    [orders]
  );
  const visible = orders.filter(FILTERS.find((f) => f.id === filter)!.match);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="radiogroup" aria-label="Filter orders" className="flex flex-wrap gap-1.5">
          {FILTERS.filter((f) => f.id === 'all' || counts[f.id] > 0).map((f) => (
            <button
              key={f.id}
              type="button"
              role="radio"
              aria-checked={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                filter === f.id ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {f.label}
              <span className="tabular-nums opacity-80">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link href={settingsHref('addresses')}>
            <MapPin className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" /> Addresses
          </Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : isError ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border p-4 text-sm">
          <span className="text-destructive-strong">We couldn&apos;t load your orders.</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        </div>
      ) : !orders.length ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed p-12 text-center">
          <PackageOpen className="h-10 w-10 text-muted-foreground" aria-hidden="true" />
          <p className="font-medium">No orders yet</p>
          <p className="text-sm text-muted-foreground">Licences and merch you buy will show up here.</p>
          <Button asChild>
            <Link href="/marketplace">Start shopping</Link>
          </Button>
        </div>
      ) : !visible.length ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">No orders in this group.</p>
      ) : (
        <ul className="space-y-3">
          {visible.map((order) => (
            <li key={order.id}>
              <Link
                href={settingsHref('orders', order.id)}
                className="flex items-center gap-4 rounded-lg border p-4 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex -space-x-3">
                  {order.items.slice(0, 3).map((i) => (
                    <div key={i.id} className="h-14 w-14 overflow-hidden rounded-md border-2 border-background bg-muted">
                      <ProductImage src={i.image_url} alt={i.product_title || i.artwork_title || 'Item'} />
                    </div>
                  ))}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{order.order_number}</span>
                    <StatusBadge map={ORDER_STATUS} status={order.status} />
                  </div>
                  <p className="truncate text-sm text-muted-foreground">
                    {formatDate(order.created_at)} ·{' '}
                    {order.items
                      .map((i) => i.product_title || i.artwork_title || i.description)
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>

                <span className="font-semibold tabular-nums">{formatMoney(order.total_cents)}</span>
                <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
