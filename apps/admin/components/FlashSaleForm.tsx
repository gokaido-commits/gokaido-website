"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import { fromIstInput, toIstInput } from "../lib/datetime";
import type { Category, FlashSale } from "../lib/types";
import ProductPicker, { type PickedProduct } from "./ProductPicker";

interface Props {
  sale: FlashSale | null;
  onDone: () => void;
  onCancel: () => void;
}

export default function FlashSaleForm({ sale, onDone, onCancel }: Props) {
  const [name, setName] = useState(sale?.name ?? "");
  const [discountPercent, setDiscountPercent] = useState(sale ? String(sale.discountPercent) : "");
  const [scope, setScope] = useState<FlashSale["scope"]>(sale?.scope ?? "all");
  const [categories, setCategories] = useState<string[]>(sale?.categories ?? []);
  const [products, setProducts] = useState<PickedProduct[]>(
    (sale?.products ?? []).map((p) => ({ ...p, image: p.cardImage || p.images?.[0] || null }))
  );
  const [startsAt, setStartsAt] = useState(toIstInput(sale?.startsAt ?? new Date().toISOString()));
  const [endsAt, setEndsAt] = useState(toIstInput(sale?.endsAt));
  const [showBar, setShowBar] = useState(sale?.showBar ?? true);
  const [isActive, setIsActive] = useState(sale?.isActive ?? true);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<{ categories: Category[] }>("/api/categories")
      .then((res) => setAllCategories(res.categories))
      .catch(() => setError("Couldn't load categories"));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const payload = {
      name,
      discountPercent: Number(discountPercent),
      scope,
      categories,
      products: products.map((p) => p._id),
      startsAt: fromIstInput(startsAt),
      endsAt: fromIstInput(endsAt),
      showBar,
      isActive,
    };
    try {
      if (sale) await api.put(`/api/admin/flash-sales/${sale._id}`, payload);
      else await api.post("/api/admin/flash-sales", payload);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save the sale");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="entity-form" onSubmit={handleSubmit}>
      <div className="page-header">
        <h1>{sale ? `Edit ${sale.name}` : "New flash sale"}</h1>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}

      <div className="form-grid">
        <label>
          Name (customers see it)
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Diwali Sale" required />
        </label>
        <label>
          Discount (%)
          <input
            type="number"
            min="1"
            max="90"
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
            required
          />
          <small className="form-hint">Taken off the selling price and rounded to whole rupees.</small>
        </label>
        <label>
          Starts (India time)
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} required />
        </label>
        <label>
          Ends (India time)
          <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} required />
        </label>
        <label>
          Applies to
          <select value={scope} onChange={(e) => setScope(e.target.value as FlashSale["scope"])}>
            <option value="all">Every product</option>
            <option value="categories">Chosen categories</option>
            <option value="products">Chosen products</option>
          </select>
        </label>
      </div>

      {scope === "categories" && (
        <div className="checkbox-row">
          {allCategories.map((c) => (
            <label key={c._id}>
              <input
                type="checkbox"
                checked={categories.includes(c.slug)}
                onChange={(e) =>
                  setCategories((prev) => (e.target.checked ? [...prev, c.slug] : prev.filter((s) => s !== c.slug)))
                }
              />
              {c.name}
            </label>
          ))}
        </div>
      )}

      {scope === "products" && (
        <>
          <ProductPicker
            label={`Add products (${products.length} chosen)`}
            value={null}
            onChange={(p) => p && setProducts((prev) => (prev.some((x) => x._id === p._id) ? prev : [...prev, p]))}
          />
          <div className="chip-row">
            {products.map((p) => (
              <button
                key={p._id}
                type="button"
                className="chip"
                title={`Remove ${p.name}`}
                onClick={() => setProducts((prev) => prev.filter((x) => x._id !== p._id))}
              >
                {p.name} ×
              </button>
            ))}
          </div>
        </>
      )}

      <div className="checkbox-row">
        <label>
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          On
        </label>
        <label>
          <input type="checkbox" checked={showBar} onChange={(e) => setShowBar(e.target.checked)} />
          Show the countdown strip at the top of the site
        </label>
      </div>

      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
