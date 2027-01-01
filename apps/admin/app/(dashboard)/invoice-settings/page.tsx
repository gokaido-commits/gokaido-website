"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../../../lib/api";
import type { InvoiceSettings } from "../../../lib/types";

type Response = { settings: InvoiceSettings; complete: boolean };
type Form = Record<keyof InvoiceSettings, string>;

const toForm = (s: InvoiceSettings): Form => ({
  legalName: s.legalName ?? "",
  address: s.address ?? "",
  gstin: s.gstin ?? "",
  email: s.email ?? "",
  phone: s.phone ?? "",
  numberPrefix: s.numberPrefix ?? "GKD",
  defaultHsnCode: s.defaultHsnCode ?? "",
  defaultGstRate: s.defaultGstRate != null ? String(s.defaultGstRate) : "",
  footerNote: s.footerNote ?? "",
});

export default function InvoiceSettingsPage() {
  const [form, setForm] = useState<Form | null>(null);
  const [complete, setComplete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get<Response>("/api/admin/invoice-settings")
      .then((res) => {
        setForm(toForm(res.settings));
        setComplete(res.complete);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Failed to load settings"));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await api.put<Response>("/api/admin/invoice-settings", form);
      setForm(toForm(res.settings));
      setComplete(res.complete);
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save settings");
    } finally {
      setSaving(false);
    }
  }

  if (!form) return error ? <p className="form-error">{error}</p> : <p>Loading…</p>;

  const field = (key: keyof Form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setSaved(false);
      setForm({ ...form, [key]: e.target.value });
    },
  });

  return (
    <form className="entity-form" onSubmit={handleSubmit}>
      <div className="page-header">
        <h1>Invoice settings</h1>
        <span className={`pill ${complete ? "pill-active" : "pill-warning"}`}>
          {complete ? "Invoices on" : "Not set up"}
        </span>
      </div>
      {!complete && (
        <p className="form-hint">
          Invoices start once the legal name, address, GSTIN, HSN code and GST rate are filled in. Until then orders
          ship without one.
        </p>
      )}
      {error && <p className="form-error">{error}</p>}
      {saved && <p className="form-success">Saved. Invoices already issued don&apos;t change.</p>}

      <h2>Seller</h2>
      <div className="form-grid">
        <label>
          Legal name
          <input {...field("legalName")} placeholder="As on the GST certificate" />
        </label>
        <label>
          GSTIN
          <input {...field("gstin")} maxLength={15} placeholder="27ABCDE1234F1Z5" />
          <small className="form-hint">
            Its first two digits are your state. Orders within it get CGST + SGST, all others IGST.
          </small>
        </label>
      </div>
      <label className="full-width">
        Registered address
        <textarea rows={3} {...field("address")} />
      </label>
      <div className="form-grid">
        <label>
          Phone (optional)
          <input {...field("phone")} />
        </label>
        <label>
          Email (optional)
          <input type="email" {...field("email")} />
        </label>
      </div>

      <h2>Tax and numbering</h2>
      <div className="form-grid">
        <label>
          Default HSN code
          <input {...field("defaultHsnCode")} inputMode="numeric" />
        </label>
        <label>
          Default GST rate (%)
          <input type="number" min="0" max="40" step="0.01" {...field("defaultGstRate")} />
          <small className="form-hint">Both can be changed per product. Check the rates with your accountant.</small>
        </label>
        <label>
          Invoice number prefix
          <input {...field("numberPrefix")} maxLength={3} required />
          <small className="form-hint">
            Numbers look like {form.numberPrefix.toUpperCase() || "GKD"}/26-27/00001 and restart every April. Changing
            the prefix starts a new series.
          </small>
        </label>
      </div>
      <label className="full-width">
        Footer note (optional)
        <textarea rows={2} {...field("footerNote")} />
      </label>

      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save settings"}
        </button>
      </div>
    </form>
  );
}
