"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Countdown from "./Countdown";

// The API drops the cached sale prices within 20s of the end.
const REFRESH_DELAY_MS = 30_000;

/** Product page: "Diwali Sale ends in 04:12:09". Brings back the normal price once it's over. */
export default function SaleCountdown({ name, endsAt }: { name: string; endsAt: string }) {
  const router = useRouter();
  const [ended, setEnded] = useState(false);

  useEffect(() => {
    if (!ended) return;
    const timer = setTimeout(() => router.refresh(), REFRESH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [ended, router]);

  return (
    <p className="m-0 font-heading text-sm font-semibold text-gold">
      {ended ? (
        `${name} has ended`
      ) : (
        <>
          {name} ends in <Countdown endsAt={endsAt} onEnd={() => setEnded(true)} className="font-bold" />
        </>
      )}
    </p>
  );
}
