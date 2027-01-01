"use client";

import { useState } from "react";
import { api, ApiError } from "../lib/api";
import { fromIstInput, toIstInput } from "../lib/datetime";
import type { Promotion } from "../lib/types";
import ImageUpload from "./ImageUpload";

interface Props {
  promotion: Promotion | null;
  onDone: () => void;
  onCancel: () => void;
}

export default function PromotionForm({ promotion, onDone, onCancel }: Props) {
  const [kind, setKind] = useState<Promotion["kind"]>(promotion?.kind ?? "popup");
  const [title, setTitle] = useState(promotion?.title ?? "");
  const [text, setText] = useState(promotion?.text ?? "");
  const [image, setImage] = useState(promotion?.image ?? "");
  const [couponCode, setCouponCode] = useState(promotion?.couponCode ?? "");
  const [buttonLabel, setButtonLabel] = useState(promotion?.buttonLabel ?? "");
  const [buttonUrl, setButtonUrl] = useState(promotion?.buttonUrl ?? "");
  const [delaySeconds, setDelaySeconds] = useState(String(promotion?.delaySeconds ?? 5));
  const [homepageOnly, setHomepageOnly] = useState(promotion?.homepageOnly ?? false);
  const [showCountdown, setShowCountdown] = useState(promotion?.showCountdown ?? false);
  const [startsAt, setStartsAt] = useState(toIstInput(promotion?.startsAt));
  const [endsAt, setEndsAt] = useState(toIstInput(promotion?.endsAt));
  const [isActive, setIsActive] = useState(promotion?.isActive ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const popup = kind === "popup";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    const payload = {
      kind,
      title,
      text: popup ? text : "",
      image: popup ? image : "",
      couponCode,
      buttonLabel,
      buttonUrl,
      delaySeconds: Number(delaySeconds) || 0,
      homepageOnly: popup && homepageOnly,
      showCountdown,
      startsAt: fromIstInput(startsAt),
      endsAt: fromIstInput(endsAt),
      isActive,
    };
    try {
      if (promotion) await api.put(`/api/admin/promotions/${promotion._id}`, payload);
      else await api.post("/api/admin/promotions", payload);
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="entity-form" onSubmit={handleSubmit}>
      <div className="page-header">
        <h1>{promotion ? `Edit ${promotion.title}` : "New popup or banner"}</h1>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}

      <div className="form-grid">
        <label>
          Type
          <select value={kind} onChange={(e) => setKind(e.target.value as Promotion["kind"])}>
            <option value="popup">Popup</option>
            <option value="bar">Banner (strip above the menu)</option>
          </select>
        </label>
        <label>
          {popup ? "Heading" : "Text"}
          <input
            value={title}
            maxLength={160}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={popup ? "e.g. 10% off your first order" : "e.g. Free shipping this weekend"}
            required
          />
          {!popup && <small className="form-hint">One line. Keep it under about 40 characters so it fits on phones.</small>}
        </label>
      </div>

      {popup && (
        <>
          <label className="full-width">
            Text (optional)
            <textarea rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <label className="full-width">
            Image (optional)
            <small className="form-hint">Shown at the top, cropped to 4:3.</small>
            <ImageUpload purpose="banner" value={image} onChange={setImage} />
          </label>
        </>
      )}

      <div className="form-grid">
        <label>
          Button text (optional)
          <input value={buttonLabel} maxLength={40} onChange={(e) => setButtonLabel(e.target.value)} placeholder="e.g. Shop now" />
        </label>
        <label>
          Link (optional)
          <input value={buttonUrl} onChange={(e) => setButtonUrl(e.target.value)} placeholder="/best-sellers or https://…" />
        </label>
        <label>
          Coupon code to show (optional)
          <input value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} />
          <small className="form-hint">Only displayed. Create the code itself under Coupons.</small>
        </label>
        {popup && (
          <label>
            Open after (seconds)
            <input type="number" min="0" max="120" value={delaySeconds} onChange={(e) => setDelaySeconds(e.target.value)} />
          </label>
        )}
        <label>
          Starts (India time, optional)
          <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
        </label>
        <label>
          Ends (India time, optional)
          <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </label>
      </div>

      <div className="checkbox-row">
        <label>
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          On
        </label>
        <label>
          <input type="checkbox" checked={showCountdown} onChange={(e) => setShowCountdown(e.target.checked)} />
          Show a countdown to the end time
        </label>
        {popup && (
          <label>
            <input type="checkbox" checked={homepageOnly} onChange={(e) => setHomepageOnly(e.target.checked)} />
            Homepage only
          </label>
        )}
      </div>

      <div className="form-actions">
        <button type="submit" disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
