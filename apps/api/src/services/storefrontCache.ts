// Tells the storefront to drop cached pages (its POST /api/revalidate) when
// something that must show at once changes. Needs REVALIDATE_SECRET set to the
// same value in the API and the storefront; without it the pages just refresh
// on their normal timers (1-10 minutes).

import { Promotion } from "@gokaido/database";
import { getLiveSales, invalidateFlashSales } from "./flashSales.js";

const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SWEEP_INTERVAL_MS = 20_000;

/** Never throws: a stale page must not fail the save that caused it. */
export async function refreshStorefront(...tags: string[]): Promise<void> {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return;
  try {
    const res = await fetch(`${SITE_URL}/api/revalidate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}` },
      body: JSON.stringify({ tags }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`[storefront cache] refresh refused: ${res.status}`);
  } catch (err) {
    console.error("[storefront cache] refresh failed:", err instanceof Error ? err.message : err);
  }
}

/** Every cached thing that shows a price. */
export const PRICE_TAGS = ["products", "collections", "reels", "promotions"];

// A scheduled sale or banner starts and ends without anybody saving anything,
// so watch for the moment the running set changes.
export function startStorefrontSweep(): void {
  let previous: string | null = null;
  const run = async () => {
    try {
      const now = new Date();
      invalidateFlashSales();
      const [sales, promotions] = await Promise.all([
        getLiveSales(now),
        Promotion.find(livePromotionFilter(now)).select("_id").sort({ _id: 1 }).lean<{ _id: unknown }[]>(),
      ]);
      const current = JSON.stringify([sales.map((s) => s.id).sort(), promotions.map((p) => String(p._id))]);
      if (previous !== null && previous !== current) await refreshStorefront(...PRICE_TAGS);
      previous = current;
    } catch (err) {
      console.error("[storefront cache] sweep failed:", err);
    }
  };
  void run();
  setInterval(run, SWEEP_INTERVAL_MS).unref();
}

export function livePromotionFilter(now: Date): Record<string, unknown> {
  return {
    isActive: true,
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $lte: now } }] },
      { $or: [{ endsAt: null }, { endsAt: { $gt: now } }] },
    ],
  };
}
