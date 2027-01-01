import { cache } from "react";
import { apiGet } from "./pdp/api";

/** An announcement from admin → Promotions, or a running flash sale's bar. */
export interface Promotion {
  _id: string;
  title: string;
  text?: string;
  image?: string;
  couponCode?: string;
  buttonLabel?: string;
  buttonUrl?: string;
  delaySeconds?: number;
  homepageOnly?: boolean;
  showCountdown?: boolean;
  endsAt?: string;
}

/** What to show now. Purged by the API when it changes (POST /api/revalidate), else refreshed every 5 min. */
export const getPromotions = cache(async (): Promise<{ bar: Promotion | null; popup: Promotion | null }> => {
  try {
    const { bar, popup } = await apiGet<{ bar?: Promotion | null; popup?: Promotion | null }>("/promotions/live", {
      revalidate: 300,
      tags: ["promotions"],
    });
    return { bar: bar ?? null, popup: popup ?? null };
  } catch {
    return { bar: null, popup: null };
  }
});
