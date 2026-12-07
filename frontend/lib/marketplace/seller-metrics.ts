// Per-seller views of an order, shared by the store overview and its tests.
// An order can hold several sellers' items and fulfilments, so every number
// on a seller's dashboard must look at that seller's share only.
import type { Order } from '@/services/api/marketplaceApi';

/** This seller's line items (all items when the API did not tag a seller). */
export function myItems(order: Order, sellerId?: string) {
  return (order.items ?? []).filter((i) => !sellerId || !i.seller_id || i.seller_id === sellerId);
}

export function myRevenueCents(order: Order, sellerId?: string): number {
  return myItems(order, sellerId).reduce((s, i) => s + i.unit_price_cents * i.quantity, 0);
}

/**
 * Paid orders with this seller's merch that this seller has not shipped.
 * The old "Awaiting shipment" tile counted every paid order with merch,
 * including ones already marked shipped, so it never went down.
 */
export function needsShipping(order: Order, sellerId?: string): boolean {
  if (order.status !== 'paid') return false;
  if (!myItems(order, sellerId).some((i) => i.item_type === 'merch_variant')) return false;
  const mine = (order.fulfillments ?? []).filter((f) => !sellerId || !f.seller_id || f.seller_id === sellerId);
  return !mine.some((f) => f.status === 'shipped' || f.status === 'delivered');
}
