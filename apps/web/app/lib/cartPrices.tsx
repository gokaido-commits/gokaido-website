"use client";

// The bag remembers each item's price from when it was added. On the cart and
// checkout pages this brings those up to date, so the total shown is the total
// charged even if a flash sale started or ended since.

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { apiRequest } from "./auth/authStore";
import { useCart } from "./cartStore";

export default function CartPrices() {
  const { items, hydrated, updatePrices } = useCart();
  const pathname = usePathname();
  const active = hydrated && (pathname === "/cart" || pathname.startsWith("/checkout"));
  const lines = JSON.stringify(
    items.flatMap((i) => (i.productId ? [{ productId: i.productId, variantSku: i.id, quantity: 1 }] : [])),
  );

  useEffect(() => {
    if (!active || lines === "[]") return;
    let stale = false;
    const refresh = () =>
      apiRequest<{ prices: { variantSku: string; price: number }[] }>("/cart/prices", {
        method: "POST",
        body: `{"items":${lines}}`,
      })
        .then(({ prices }) => !stale && updatePrices(new Map(prices.map((p) => [p.variantSku, p.price]))))
        // Best effort: placing the order checks the total again.
        .catch(() => {});
    void refresh();
    // Coming back to a tab left open.
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stale = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, lines, updatePrices]);

  return null;
}
