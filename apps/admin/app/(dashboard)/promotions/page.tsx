"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../../lib/api";
import { formatIst, runState } from "../../../lib/datetime";
import type { Promotion } from "../../../lib/types";
import PromotionForm from "../../../components/PromotionForm";

export default function PromotionsPage() {
  const [promotions, setPromotions] = useState<Promotion[] | null>(null);
  const [editing, setEditing] = useState<Promotion | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPromotions((await api.get<{ promotions: Promotion[] }>("/api/admin/promotions")).promotions);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleDelete(promotion: Promotion) {
    if (!window.confirm(`Delete "${promotion.title}"?`)) return;
    try {
      await api.delete(`/api/admin/promotions/${promotion._id}`);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete");
    }
  }

  if (editing) {
    return (
      <PromotionForm
        promotion={editing === "new" ? null : editing}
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
        <h1>Popups &amp; banners</h1>
        <button type="button" onClick={() => setEditing("new")}>
          New popup or banner
        </button>
      </div>
      <p className="form-hint">
        The site shows one popup and one banner at a time: the newest live one of each. A running flash sale&apos;s
        countdown takes the banner&apos;s place. Once a visitor closes one, they don&apos;t see it again.
      </p>
      {error && <p className="form-error">{error}</p>}
      {!promotions ? (
        !error && <p>Loading…</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Text</th>
                <th>Type</th>
                <th>Starts</th>
                <th>Ends</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {promotions.map((p) => {
                const state = runState(p);
                return (
                  <tr key={p._id}>
                    <td className="cell-wrap">{p.title}</td>
                    <td>{p.kind === "bar" ? "Banner" : "Popup"}</td>
                    <td>{formatIst(p.startsAt)}</td>
                    <td>{formatIst(p.endsAt)}</td>
                    <td>
                      <span className={`pill ${state.pill}`}>{state.label}</span>
                    </td>
                    <td className="row-actions">
                      <button type="button" onClick={() => setEditing(p)}>
                        Edit
                      </button>
                      <button type="button" onClick={() => handleDelete(p)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
              {promotions.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty-row">
                    No popups or banners yet.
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
