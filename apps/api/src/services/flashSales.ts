// Flash sales: "X% off" between two moments. Prices on products never change;
// every place that reads a price for a customer (listings, product page, cart,
// order, feed) runs it through here, so a sale starts and ends by itself.
//
// A sale shows up as a lower `basePrice` with the normal price as the `mrp`,
// so strike-throughs work without the caller knowing about sales. Admin
// requests must NOT get sale prices: the product form would save them back.

import { FlashSale, mongoose, type FlashSaleScope } from "@gokaido/database";

export interface LiveSale {
  id: string;
  name: string;
  discountPercent: number;
  scope: FlashSaleScope;
  categories: Set<string>;
  products: Set<string>;
  startsAt: Date;
  endsAt: Date;
  showBar: boolean;
}

const CACHE_MS = 15_000;
let cache: { at: number; sales: LiveSale[] } | null = null;

export function invalidateFlashSales(): void {
  cache = null;
}

/** Sales running right now. The list is cached for 15s; start and end times are checked on every call. */
export async function getLiveSales(now = new Date()): Promise<LiveSale[]> {
  if (!cache || now.getTime() - cache.at > CACHE_MS || now.getTime() < cache.at) {
    const docs = await FlashSale.find({ isActive: true, endsAt: { $gt: now } }).lean<
      (Omit<LiveSale, "id" | "categories" | "products"> & { _id: unknown; categories?: string[]; products?: unknown[] })[]
    >();
    cache = {
      at: now.getTime(),
      sales: docs.map((d) => ({
        id: String(d._id),
        name: d.name,
        discountPercent: d.discountPercent,
        scope: d.scope,
        categories: new Set(d.categories ?? []),
        products: new Set((d.products ?? []).map(String)),
        startsAt: d.startsAt,
        endsAt: d.endsAt,
        showBar: d.showBar,
      })),
    };
  }
  return cache.sales.filter((s) => s.startsAt <= now && s.endsAt > now);
}

/** The sale a product gets. When several cover it, the biggest discount wins (they don't add up). */
export function saleFor(sales: LiveSale[], product: { _id: unknown; category: string }): LiveSale | null {
  let best: LiveSale | null = null;
  for (const sale of sales) {
    const covered =
      sale.scope === "all" ||
      (sale.scope === "categories" && sale.categories.has(product.category)) ||
      (sale.scope === "products" && sale.products.has(String(product._id)));
    if (covered && (!best || sale.discountPercent > best.discountPercent)) best = sale;
  }
  return best;
}

/** Whole rupees, never below ₹1 for something that isn't free. */
export function salePrice(price: number, sale: LiveSale | null): number {
  if (!sale || price <= 0) return price;
  return Math.min(price, Math.max(1, Math.round((price * (100 - sale.discountPercent)) / 100)));
}

/** The variant as customers should see it while `sale` runs. */
export function onSale<V extends { basePrice: number; mrp?: number }>(variant: V, sale: LiveSale | null): V {
  const price = salePrice(variant.basePrice, sale);
  if (price === variant.basePrice) return variant;
  return { ...variant, basePrice: price, mrp: Math.max(variant.mrp ?? 0, variant.basePrice) };
}

/** What the storefront needs to show on a product that's in a sale. */
export function saleInfo(sale: LiveSale | null) {
  return sale && { name: sale.name, discountPercent: sale.discountPercent, endsAt: sale.endsAt };
}

/** Mongo filter for "products in a running sale". */
export function onSaleFilter(sales: LiveSale[]): Record<string, unknown> {
  if (sales.some((s) => s.scope === "all")) return {};
  const categories = sales.flatMap((s) => (s.scope === "categories" ? [...s.categories] : []));
  const products = sales.flatMap((s) =>
    s.scope === "products" ? [...s.products].map((id) => new mongoose.Types.ObjectId(id)) : []
  );
  return { $or: [{ category: { $in: categories } }, { _id: { $in: products } }] };
}
