"use client";

import { useEffect, useRef, useState } from "react";

const pad = (n: number) => String(n).padStart(2, "0");

/** "2d 04:12:09" until `endsAt`. Empty until mounted, since the server can't know the visitor's clock. */
export default function Countdown({ endsAt, onEnd, className }: { endsAt: string; onEnd?: () => void; className?: string }) {
  const [left, setLeft] = useState<number | null>(null);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    const end = new Date(endsAt).getTime();
    let timer: ReturnType<typeof setInterval>;
    const tick = () => {
      const ms = end - Date.now();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      if (ms <= 0) {
        clearInterval(timer);
        onEndRef.current?.();
      }
    };
    timer = setInterval(tick, 1000);
    tick();
    return () => clearInterval(timer);
  }, [endsAt]);

  if (left === null) return <span className={className} aria-hidden="true" />;
  const days = Math.floor(left / 86400);
  const clock = [Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, left % 60].map(pad).join(":");
  // role="timer" isn't announced every second, but can be read on demand.
  return (
    <span role="timer" className={`tabular-nums ${className ?? ""}`}>
      {days > 0 && `${days}d `}
      {clock}
    </span>
  );
}
