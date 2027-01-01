"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getConsent } from "../../lib/cookieConsent";
import type { Promotion } from "../../lib/promotions";
import Countdown from "./Countdown";
import { dismiss, isDismissed } from "./dismissed";

// Never over someone who's paying, signing in, or reading the small print.
const QUIET_PATHS = /^\/(cart|checkout|orders|account|unsubscribe|privacy-policy|terms-of-service|cookie-policy)(\/|$)/;
const RETRY_MS = 3000;

/** The promotional popup: once per visitor, after its delay, and never on top of the cookie banner or another dialog. */
export default function PromoPopup({ promo }: { promo: Promotion }) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const allowed = !QUIET_PATHS.test(pathname) && (!promo.homepageOnly || pathname === "/");

  useEffect(() => {
    if (!allowed) {
      setOpen(false);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const tryOpen = () => {
      if (isDismissed(promo._id) || (promo.endsAt && new Date(promo.endsAt).getTime() <= Date.now())) return;
      const busy = getConsent() === null || document.querySelector('[aria-modal="true"]:not([aria-hidden="true"]), dialog[open]');
      if (busy) timer = setTimeout(tryOpen, RETRY_MS);
      else setOpen(true);
    };
    timer = setTimeout(tryOpen, (promo.delaySeconds ?? 5) * 1000);
    return () => clearTimeout(timer);
  }, [allowed, promo]);

  // A native modal dialog: focus trap, Esc and the backdrop come with it.
  useEffect(() => {
    if (open) dialogRef.current?.showModal();
  }, [open]);

  if (!open) return null;

  const close = () => {
    dismiss(promo._id);
    setOpen(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(promo.couponCode!);
      setCopied(true);
    } catch {
      // Clipboard blocked — the code is there to type.
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="promo-popup-title"
      onClose={close}
      onClick={(event) => event.target === event.currentTarget && close()}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-paper/15 bg-panel p-0 text-paper shadow-[0_20px_60px_rgba(0,0,0,0.6)] backdrop:bg-black/70"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={close}
        className="absolute top-2 right-2 z-10 flex size-9 cursor-pointer items-center justify-center rounded-full border-0 bg-black/60 p-0 text-xl leading-none text-white"
      >
        ×
      </button>
      {promo.image && (
        <div className="relative aspect-4/3 w-full">
          <Image src={promo.image} alt="" fill sizes="416px" className="object-cover" />
        </div>
      )}
      <div className="flex flex-col items-center gap-4 p-6 pt-7 text-center">
        <h2 id="promo-popup-title" className="m-0 px-6 font-heading text-xl font-extrabold uppercase">
          {promo.title}
        </h2>
        {promo.text && <p className="m-0 font-sans text-sm leading-relaxed whitespace-pre-line text-paper/70">{promo.text}</p>}
        {promo.endsAt && promo.showCountdown && (
          <p className="m-0 font-heading text-sm text-paper/70">
            Ends in <Countdown endsAt={promo.endsAt} onEnd={close} className="font-bold text-paper" />
          </p>
        )}
        {promo.couponCode && (
          <button
            type="button"
            onClick={copy}
            className="cursor-pointer rounded-lg border border-dashed border-gold bg-transparent px-4 py-2 font-heading text-sm font-bold tracking-[0.08em] text-gold"
          >
            {promo.couponCode}
            <span className="ml-3 font-sans text-xs font-normal tracking-normal text-paper/60" aria-live="polite">
              {copied ? "Copied" : "Tap to copy"}
            </span>
          </button>
        )}
        {promo.buttonUrl && (
          <Link
            href={promo.buttonUrl}
            onClick={close}
            className="flex h-12 w-full items-center justify-center rounded-lg bg-red font-heading text-xs font-bold tracking-[0.06em] text-white uppercase hover:opacity-90"
          >
            {promo.buttonLabel || "Shop now"}
          </Link>
        )}
      </div>
    </dialog>
  );
}
