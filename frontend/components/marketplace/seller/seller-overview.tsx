'use client';

// Store overview for sellers, artists with a store, and brand stores.
// Range-aware revenue/orders, what to ship next, best sellers, catalogue
// health and recent orders.

import { useMemo } from 'react';
import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import {
  AlertOctagon,
  ArrowRight,
  CircleDollarSign,
  Package,
  PackagePlus,
  Receipt,
  ShoppingBag,
  Truck,
  Wallet,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/marketplace/status-badge';
import {
  AttentionCard,
  KpiCard,
  KpiGrid,
  RangePicker,
  RankedBars,
  TrendChartCard,
  useDashboardRange,
  type AttentionItem,
} from '@/components/dashboard/kit';
import { useConnectPayouts } from '@/components/dashboard/use-connect-payouts';
import { useAuth } from '@/store/AuthContext';
import {
  useGetMyMerchProductsQuery,
  useGetMyPayoutsQuery,
  useGetMySellerSummaryQuery,
  useGetSellerOrdersQuery,
  type Order,
} from '@/services/api/marketplaceApi';
import { MERCH_STATUS, ORDER_STATUS, formatDate, formatMoney } from '@/lib/marketplace/format';
import { myItems, myRevenueCents, needsShipping } from '@/lib/marketplace/seller-metrics';
import {
  bucketSeries,
  inRange,
  inWindow,
  percentChange,
  previousRange,
  rangeLabel,
} from '@/lib/dashboard/metrics';

/** Kept for existing imports (other pages use the plain tile). */
export function StatTile({
  label,
  value,
  icon,
  hint,
}: {
  label: string;
  value: React.ReactNode;
  icon: LucideIcon;
  hint?: string;
}) {
  return <KpiCard label={label} value={value} icon={icon} hint={hint} />;
}

const COUNTED: Order['status'][] = ['paid', 'fulfilled'];
const dollars = (n: number) => formatMoney(Math.round(n * 100));

export function SellerOverview({ storeBase }: { storeBase: string }) {
  const { user } = useAuth();
  const sellerId = user?.id;
  const [range, setRange] = useDashboardRange('store');

  const { data: summary, isLoading: summaryLoading } = useGetMySellerSummaryQuery();
  const { data: orders = [], isLoading: ordersLoading } = useGetSellerOrdersQuery();
  const { data: payouts = [], isLoading: payoutsLoading } = useGetMyPayoutsQuery();
  const { data: products = [], isLoading: productsLoading } = useGetMyMerchProductsQuery();
  const connect = useConnectPayouts();

  const sales = useMemo(() => orders.filter((o) => COUNTED.includes(o.status)), [orders]);

  const kpi = useMemo(() => {
    const prev = previousRange(range);
    const cur = sales.filter((o) => inRange(o.paid_at ?? o.created_at, range));
    const before = sales.filter((o) => inWindow(o.paid_at ?? o.created_at, prev));
    const revenue = cur.reduce((s, o) => s + myRevenueCents(o, sellerId), 0);
    const revenueBefore = before.reduce((s, o) => s + myRevenueCents(o, sellerId), 0);
    const units = cur.reduce((s, o) => s + myItems(o, sellerId).reduce((u, i) => u + i.quantity, 0), 0);
    return {
      revenue,
      revenueDelta: percentChange(revenue, revenueBefore),
      orders: cur.length,
      ordersDelta: percentChange(cur.length, before.length),
      aov: cur.length ? Math.round(revenue / cur.length) : 0,
      units,
    };
  }, [sales, range, sellerId]);

  const pendingNet = payouts.filter((p) => p.status === 'pending' || p.status === 'on_hold').reduce((s, p) => s + p.net_cents, 0);
  const paidNet = payouts.filter((p) => p.status === 'paid').reduce((s, p) => s + p.net_cents, 0);

  const series = useMemo(
    () =>
      bucketSeries<Order>(
        sales,
        (o) => o.paid_at ?? o.created_at,
        { revenue: (o) => myRevenueCents(o, sellerId) / 100, orders: () => 1 },
        range
      ),
    [sales, range, sellerId]
  );

  const toShip = useMemo(() => orders.filter((o) => needsShipping(o, sellerId)), [orders, sellerId]);

  const topProducts = useMemo(() => {
    const by = new Map<string, { id: string; label: string; value: number; units: number }>();
    for (const o of sales) {
      if (!inRange(o.paid_at ?? o.created_at, range)) continue;
      for (const i of myItems(o, sellerId)) {
        const id = i.merch_product_id ?? i.artwork_id ?? i.description ?? i.id;
        const label = i.product_title ?? i.artwork_title ?? i.description ?? 'Item';
        const row = by.get(id) ?? { id, label, value: 0, units: 0 };
        row.value += i.unit_price_cents * i.quantity;
        row.units += i.quantity;
        by.set(id, row);
      }
    }
    return [...by.values()]
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
      .map((r) => ({ ...r, sub: `${r.units} sold` }));
  }, [sales, range, sellerId]);

  const byStatus = summary?.products_by_status ?? {};
  const statusOrder = (Object.keys(MERCH_STATUS) as (keyof typeof MERCH_STATUS)[]).filter((k) => (byStatus[k] ?? 0) > 0);

  const attention = useMemo<AttentionItem[]>(() => {
    const items: AttentionItem[] = [];
    if (toShip.length) {
      items.push({
        id: 'ship',
        icon: Truck,
        tone: 'action',
        title: `${toShip.length} order${toShip.length === 1 ? '' : 's'} to ship`,
        description: `Oldest from ${formatDate(toShip[toShip.length - 1]!.created_at)}`,
        href: `${storeBase}/orders`,
        cta: 'Ship now',
      });
    }
    const disputed = orders.filter((o) => o.status === 'disputed').length;
    if (disputed) {
      items.push({
        id: 'disputed',
        icon: AlertOctagon,
        tone: 'warning',
        title: `${disputed} disputed order${disputed === 1 ? '' : 's'}`,
        description: 'Payouts for these are on hold until resolved.',
        href: `${storeBase}/orders`,
        cta: 'Review',
      });
    }
    const rejected = products.filter((p) => p.status === 'rejected').length;
    if (rejected) {
      items.push({
        id: 'rejected',
        icon: AlertOctagon,
        tone: 'warning',
        title: `${rejected} product${rejected === 1 ? ' was' : 's were'} rejected`,
        description: 'Fix and resubmit to get them listed.',
        href: `${storeBase}/products`,
        cta: 'Fix',
      });
    }
    const drafts = products.filter((p) => p.status === 'draft').length;
    if (drafts) {
      items.push({
        id: 'drafts',
        icon: Package,
        tone: 'info',
        title: `${drafts} draft product${drafts === 1 ? '' : 's'} not yet submitted`,
        description: 'Submit for review to start selling.',
        href: `${storeBase}/products`,
        cta: 'Finish',
      });
    }
    return items;
  }, [toShip, orders, products, storeBase]);

  const loading = ordersLoading || summaryLoading;

  return (
    <div className="space-y-6">
      {connect.status && !connect.payoutsEnabled && (
        <Alert>
          <Wallet className="h-4 w-4" />
          <AlertTitle>Connect a payout account</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Earnings are held until a Stripe account is connected.
            <Button size="sm" disabled={connect.connecting} onClick={connect.connect}>
              {connect.connecting ? 'Opening Stripe…' : connect.actionLabel}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{rangeLabel(range)}</p>
        <div className="flex flex-wrap items-center gap-2">
          <RangePicker value={range} onChange={setRange} />
          <Button size="sm" asChild>
            <Link href={`${storeBase}/products/new`}>
              <PackagePlus className="mr-2 h-4 w-4" aria-hidden="true" />
              New product
            </Link>
          </Button>
        </div>
      </div>

      <KpiGrid>
        <KpiCard
          label="Revenue"
          icon={CircleDollarSign}
          loading={loading}
          value={formatMoney(kpi.revenue)}
          delta={kpi.revenueDelta}
          hint="Your items in paid orders, before fees"
          href={`${storeBase}/orders`}
        />
        <KpiCard
          label="Orders"
          icon={Receipt}
          loading={loading}
          value={kpi.orders}
          delta={kpi.ordersDelta}
          hint={`${kpi.units} unit${kpi.units === 1 ? '' : 's'} · ${formatMoney(kpi.aov)} avg.`}
          href={`${storeBase}/orders`}
        />
        <KpiCard
          label="To ship"
          icon={Truck}
          loading={ordersLoading}
          value={toShip.length}
          emphasis={toShip.length > 0}
          hint={toShip.length ? 'Paid orders waiting on you' : 'Nothing waiting'}
          href={`${storeBase}/orders`}
        />
        <KpiCard
          label="Pending payouts"
          icon={Wallet}
          loading={payoutsLoading}
          value={formatMoney(pendingNet)}
          hint={`${formatMoney(paidNet)} paid out so far`}
          href={`${storeBase}/payouts`}
        />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <TrendChartCard
            title="Sales"
            description={rangeLabel(range)}
            loading={ordersLoading}
            data={series}
            metrics={[
              { key: 'revenue', label: 'Revenue', format: dollars, total: formatMoney(kpi.revenue) },
              { key: 'orders', label: 'Orders', total: kpi.orders },
            ]}
            empty={
              <>
                <span>No sales in this period.</span>
                <Link href={`${storeBase}/products`} className="font-medium text-accent-foreground underline-offset-4 hover:underline">
                  Check your listings
                </Link>
              </>
            }
          />
        </div>
        <AttentionCard items={attention} loading={ordersLoading || productsLoading} emptyText="No orders to ship and no products need fixing." />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Best sellers</CardTitle>
            <CardDescription>{rangeLabel(range)}</CardDescription>
          </CardHeader>
          <CardContent>
            {ordersLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <RankedBars rows={topProducts} format={(n) => formatMoney(n)} emptyText="No sales in this period." />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="text-base">Catalogue</CardTitle>
              <CardDescription>{summary?.products_total ?? products.length} products</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link href={`${storeBase}/products`}>
                Manage <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {summaryLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : statusOrder.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-4 text-center">
                <ShoppingBag className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Turn your artwork into products buyers can order.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {statusOrder.map((st) => (
                  <li key={st}>
                    <Link
                      href={`${storeBase}/products`}
                      className="flex items-center justify-between rounded-md px-2 py-1.5 text-sm hover:bg-muted/60"
                    >
                      <StatusBadge map={MERCH_STATUS} status={st} />
                      <span className="font-medium tabular-nums">{byStatus[st] ?? 0}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Button className="w-full" variant="outline" asChild>
              <Link href={`${storeBase}/products/new`}>Create a product</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Recent orders</CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href={`${storeBase}/orders`}>
                All <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {ordersLoading ? (
              <Skeleton className="h-40 w-full" />
            ) : orders.length ? (
              <ul className="divide-y">
                {orders.slice(0, 5).map((o) => {
                  const first = myItems(o, sellerId)[0];
                  return (
                    <li key={o.id}>
                      <Link
                        href={`${storeBase}/orders`}
                        className="flex items-center gap-3 py-2.5 text-sm hover:bg-muted/40"
                      >
                        <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded bg-muted">
                          {first?.image_url && (
                            // Mockups come from print-provider CDNs that next/image may not allow.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={first.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{o.order_number}</span>
                          <span className="block text-xs text-muted-foreground">
                            {formatDate(o.created_at)} · {formatMoney(myRevenueCents(o, sellerId))}
                          </span>
                        </span>
                        <StatusBadge map={ORDER_STATUS} status={o.status} />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">No orders yet.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
