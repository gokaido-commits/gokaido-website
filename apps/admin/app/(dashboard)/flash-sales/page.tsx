"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../../lib/api";
import { formatIst, runState } from "../../../lib/datetime";
import type { FlashSale } from "../../../lib/types";
import FlashSaleForm from "../../../components/FlashSaleForm";

function appliesTo(sale: FlashSale): string {
  if (sale.scope === "all") return "Every product";
  const n = sale.scope === "categories" ? sale.categories.length : sale.products.length;
  const noun = sale.scope === "categories" ? (n === 1 ? "category" : "categories") : n === 1 ? "product" : "products";
  return `${n} ${noun}`;
}

export default function FlashSalesPage() {
  const [sales, setSales] = useState<FlashSale[] | null>(null);
  const [editing, setEditing] = useState<FlashSale | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setSales((await api.get<{ flashSales: FlashSale[] }>("/api/admin/flash-sales")).flashSales);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load flash sales");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(sale: FlashSale) {
    if (!window.confirm(`Delete "${sale.name}"? If it's running, prices go back to normal straight away.`)) return;
    try {
      await api.delete(`/api/admin/flash-sales/${sale._id}`);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete");
    }
  }

  if (editing) {
    return (
      <FlashSaleForm
        sale={editing === "new" ? null : editing}
        onDone={() => {
          setEditing(null);
          load();
        }}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>Flash sales</h1>
        <button type="button" onClick={() => setEditing("new")}>
          New flash sale
        </button>
      </div>
      <p className="form-hint">
        Prices drop at the start time and go back by themselves at the end, everywhere on the site and in Google
        Shopping. If a product is in two sales it gets the bigger discount. Coupons still work on top of sale prices.
      </p>
      {error && <p className="form-error">{error}</p>}
      {!sales ? (
        !error && <p>Loading…</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Discount</th>
                <th>Applies to</th>
                <th>Starts</th>
                <th>Ends</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => {
                const state = runState(s);
                return (
                  <tr key={s._id}>
                    <td>{s.name}</td>
                    <td className="mono">{s.discountPercent}%</td>
                    <td>{appliesTo(s)}</td>
                    <td>{formatIst(s.startsAt)}</td>
                    <td>{formatIst(s.endsAt)}</td>
                    <td>
                      <span className={`pill ${state.pill}`}>{state.label}</span>
                    </td>
                    <td className="row-actions">
                      <button type="button" onClick={() => setEditing(s)}>
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDelete(s)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
              {sales.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-row">
                    No flash sales yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
