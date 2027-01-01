import type { Metadata } from "next";
import UnsubscribeClient from "./UnsubscribeClient";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false }, referrer: "no-referrer" };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { u, k } = await searchParams;
  return (
    <main className="mx-auto max-w-360 px-4 pt-16 pb-24 sm:px-6 lg:px-8">
      <UnsubscribeClient user={typeof u === "string" ? u : ""} signature={typeof k === "string" ? k : ""} />
    </main>
  );
}
