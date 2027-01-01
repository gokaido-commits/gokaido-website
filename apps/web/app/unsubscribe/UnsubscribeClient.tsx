"use client";

import { useState } from "react";
import { ApiRequestError, apiRequest } from "../lib/auth/authStore";

/** Asks before doing it, because mail scanners open every link in an email. */
export default function UnsubscribeClient({ user, signature }: { user: string; signature: string }) {
  const [state, setState] = useState<"ask" | "busy" | "done">("ask");
  const [error, setError] = useState<string | null>(null);

  const unsubscribe = async () => {
    setState("busy");
    setError(null);
    try {
      await apiRequest("/unsubscribe", { method: "POST", body: JSON.stringify({ u: user, k: signature }) });
      setState("done");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Something went wrong. Please try again.");
      setState("ask");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 rounded-2xl border border-white/10 bg-panel px-8 py-16 text-center">
      <h1 className="m-0 font-heading text-2xl font-bold text-paper uppercase">
        {state === "done" ? "You're unsubscribed" : "Stop offer emails?"}
      </h1>
      <p className="m-0 max-w-md font-sans text-sm text-paper/60">
        {state === "done"
          ? "You won't get offers from Gokaido by email any more. You can turn them back on in your account settings."
          : "You'll still get emails about your orders."}
      </p>
      {error && <p role="alert" className="m-0 font-sans text-sm text-red">{error}</p>}
      {state !== "done" && (
        <button
          type="button"
          onClick={unsubscribe}
          disabled={state === "busy"}
          className="h-12 cursor-pointer rounded-lg border-0 bg-red px-8 font-heading text-xs font-bold tracking-[0.04em] text-paper uppercase hover:opacity-90 disabled:opacity-60"
        >
          {state === "busy" ? "Please wait…" : "Unsubscribe"}
        </button>
      )}
    </div>
  );
}
