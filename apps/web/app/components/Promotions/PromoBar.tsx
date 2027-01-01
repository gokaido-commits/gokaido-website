"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Promotion } from "../../lib/promotions";
import Countdown from "./Countdown";
import { dismiss, isDismissed } from "./dismissed";

/**
 * Thin announcement strip at the top of the navbar. Its height is fixed and
 * mirrored in globals.css (--promo-bar-h) so the page doesn't jump when the
 * navbar measures itself.
 */
export default function PromoBar({ promo }: { promo: Promotion }) {
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    setClosed(isDismissed(promo._id) || (promo.endsAt ? new Date(promo.endsAt).getTime() <= Date.now() : false));
  }, [promo._id, promo.endsAt]);

  if (closed) return null;

  const message = (
    <>
      <span className="truncate">{promo.title}</span>
      {promo.couponCode && (
        <span className="shrink-0 rounded-sm border border-dashed border-white/70 px-1.5 leading-5">{promo.couponCode}</span>
      )}
      {promo.endsAt && promo.showCountdown && (
        <Countdown
          endsAt={promo.endsAt}
          onEnd={() => setClosed(true)}
          className="min-w-[4.5em] shrink-0 rounded-sm bg-black/25 px-1.5 text-center leading-5"
        />
      )}
      {promo.buttonLabel && <span className="shrink-0 underline underline-offset-2 max-sm:hidden">{promo.buttonLabel}</span>}
    </>
  );
  const row = "flex min-w-0 items-center justify-center gap-2.5 text-white";

  return (
    <div
      role="region"
      aria-label="Announcement"
      className="relative flex h-9 items-center justify-center bg-red px-10 font-heading text-xs font-semibold"
    >
      {promo.buttonUrl ? (
        <Link href={promo.buttonUrl} className={row}>
          {message}
        </Link>
      ) : (
        <p className={`m-0 ${row}`}>{message}</p>
      )}
      <button
        type="button"
        aria-label="Close announcement"
        onClick={() => {
          dismiss(promo._id);
          setClosed(true);
        }}
        className="absolute inset-y-0 right-0 w-9 cursor-pointer border-0 bg-transparent p-0 text-lg leading-none text-white/80 hover:text-white"
      >
        ×
      </button>
    </div>
  );
}
