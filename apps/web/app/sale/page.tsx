import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Bestsellers from "../components/Bestsellers/Bestsellers";
import Pagination from "../components/Pagination/Pagination";
import { getSaleProducts } from "../lib/catalog";

// Noindex: it's empty whenever no flash sale is running.
export const metadata: Metadata = { title: "Sale", robots: { index: false } };

const PAGE_SIZE = 24;
const pageHref = (page: number) => (page > 1 ? `/sale?page=${page}` : "/sale");

export default async function SalePage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  const { page: raw } = await searchParams;
  const page = Math.max(1, Number.parseInt((Array.isArray(raw) ? raw[0] : raw) ?? "", 10) || 1);
  const results = await getSaleProducts(PAGE_SIZE, page);
  if (results.totalPages > 0 && page > results.totalPages) redirect(pageHref(results.totalPages));

  return (
    <main>
      <Bestsellers
        title="Sale"
        layout="grid"
        subtitle={results.products.length === 0 ? "There's no sale running right now. Check back soon." : undefined}
        products={results.products}
        footer={<Pagination page={page} totalPages={results.totalPages} hrefFor={pageHref} />}
      />
    </main>
  );
}
