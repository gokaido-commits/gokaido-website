"use client";

import { useEffect, useState } from "react";
import { api, ApiError } from "../lib/api";
import { fromIstInput } from "../lib/datetime";
import type { Campaign, CampaignChannel, RewardTier } from "../lib/types";

export const CHANNEL_LABELS: Record<CampaignChannel, string> = { whatsapp: "WhatsApp", sms: "SMS", email: "Email" };

const TEMPLATE_HINTS: Record<CampaignChannel, string> = {
  whatsapp: "Name of a Marketing template approved in Meta's WhatsApp Manager.",
  sms: "ID of a promotional Flow template in MSG91, approved on DLT. Its variables must be called ##var1##, ##var2##…",
  email:
    "ID of an email template in MSG91. Variables: {{var1}}, {{var2}}… and {{name}}. It must contain {{unsubscribeUrl}} as an unsubscribe link.",
};

const TIERS: { value: RewardTier; label: string }[] = [
  { value: "prime", label: "Prime" },
  { value: "elite", label: "Elite" },
  { value: "gold", label: "Gold" },
];

interface Props {
  campaign: Campaign | null;
  channelProblems: Record<CampaignChannel, string | null>;
  onDone: () => void;
  onCancel: () => void;
}

export default function CampaignForm({ campaign, channelProblems, onDone, onCancel }: Props) {
  const [id, setId] = useState(campaign?._id ?? null);
  const [name, setName] = useState(campaign?.name ?? "");
  const [channel, setChannel] = useState<CampaignChannel>(campaign?.channel ?? "whatsapp");
  const [templateId, setTemplateId] = useState(campaign?.templateId ?? "");
  const [variables, setVariables] = useState<string[]>(campaign?.variables ?? ["{{name}}"]);
  const [purchaseHistory, setPurchaseHistory] = useState(campaign?.segment.purchaseHistory ?? "all");
  const [rewardTiers, setRewardTiers] = useState<RewardTier[]>(campaign?.segment.rewardTiers ?? []);
  const [inactiveDays, setInactiveDays] = useState(String(campaign?.segment.inactiveDays ?? ""));
  const [audience, setAudience] = useState<{ matching: number; reachable: number } | null>(null);
  const [testTo, setTestTo] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const segmentKey = JSON.stringify({
    channel,
    segment: { purchaseHistory, rewardTiers, inactiveDays: inactiveDays.trim() },
  });

  useEffect(() => {
    let stale = false;
    setAudience(null);
    const timer = setTimeout(() => {
      api
        .post<{ matching: number; reachable: number }>("/api/admin/campaigns/audience", JSON.parse(segmentKey))
        .then((res) => !stale && setAudience(res))
        .catch(() => {});
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [segmentKey]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const save = async (): Promise<string> => {
    const payload = { name, templateId, variables, ...JSON.parse(segmentKey) };
    const { campaign: saved } = id
      ? await api.put<{ campaign: Campaign }>(`/api/admin/campaigns/${id}`, payload)
      : await api.post<{ campaign: Campaign }>("/api/admin/campaigns", payload);
    setId(saved._id);
    return saved._id;
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await save();
      onDone();
    });
  };

  const handleTest = () =>
    run(async () => {
      await api.post("/api/admin/campaigns/test", { channel, templateId, variables, to: testTo });
      setNotice(`Test sent to ${testTo}.`);
    });

  const handleSend = () => {
    const when = scheduledAt ? `at ${scheduledAt.replace("T", " ")} (India time)` : "now";
    const people = audience ? `${audience.reachable} customer${audience.reachable === 1 ? "" : "s"}` : "everyone who matches";
    if (!window.confirm(`Send "${name}" by ${CHANNEL_LABELS[channel]} to ${people} ${when}?`)) return;
    void run(async () => {
      const savedId = await save();
      await api.post(`/api/admin/campaigns/${savedId}/send`, { scheduledAt: fromIstInput(scheduledAt) });
      onDone();
    });
  };

  return (
    <form className="entity-form" onSubmit={handleSave}>
      <div className="page-header">
        <h1>{campaign ? `Edit ${campaign.name}` : "New campaign"}</h1>
        <button type="button" className="link-button" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {error && <p className="form-error">{error}</p>}
      {notice && <p className="form-success">{notice}</p>}

      <div className="form-grid">
        <label>
          Name (only the team sees it)
          <input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Send by
          <select value={channel} onChange={(e) => setChannel(e.target.value as CampaignChannel)}>
            {Object.entries(CHANNEL_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {channelProblems[channel] && (
            <small className="form-hint">{channelProblems[channel]}. You can save a draft, but not send it.</small>
          )}
        </label>
      </div>

      <h2>Message</h2>
      <label className="full-width">
        {channel === "whatsapp" ? "Template name" : "Template ID"}
        <input value={templateId} onChange={(e) => setTemplateId(e.target.value)} required />
        <small className="form-hint">{TEMPLATE_HINTS[channel]}</small>
      </label>
      <p className="form-hint">
        Fill in the template&apos;s variables in order. {"{{name}}"} becomes the customer&apos;s first name.
      </p>
      {variables.map((value, i) => (
        <label key={i} className="full-width">
          Variable {i + 1}
          <input
            value={value}
            onChange={(e) => setVariables((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
            required
          />
        </label>
      ))}
      <div className="chip-row">
        {variables.length < 10 && (
          <button type="button" className="link-button" onClick={() => setVariables((prev) => [...prev, ""])}>
            + Add variable
          </button>
        )}
        {variables.length > 0 && (
          <button type="button" className="link-button" onClick={() => setVariables((prev) => prev.slice(0, -1))}>
            Remove last
          </button>
        )}
      </div>

      <h2>Who gets it</h2>
      <div className="form-grid">
        <label>
          Customers
          <select
            value={purchaseHistory}
            onChange={(e) => setPurchaseHistory(e.target.value as Campaign["segment"]["purchaseHistory"])}
          >
            <option value="all">Everyone</option>
            <option value="purchased">Have ordered before</option>
            <option value="never_purchased">Have never ordered</option>
          </select>
        </label>
        {purchaseHistory !== "never_purchased" && (
          <label>
            Last order more than … days ago (optional)
            <input type="number" min="1" value={inactiveDays} onChange={(e) => setInactiveDays(e.target.value)} />
          </label>
        )}
      </div>
      <div className="checkbox-row">
        {TIERS.map((t) => (
          <label key={t.value}>
            <input
              type="checkbox"
              checked={rewardTiers.includes(t.value)}
              onChange={(e) =>
                setRewardTiers((prev) => (e.target.checked ? [...prev, t.value] : prev.filter((v) => v !== t.value)))
              }
            />
            {t.label} members
          </label>
        ))}
      </div>
      <p className="form-hint">No tier ticked means all tiers.</p>
      <p>
        {audience ? (
          <>
            <strong>{audience.reachable}</strong> of {audience.matching} matching customers agreed to get offers by{" "}
            {CHANNEL_LABELS[channel]}. Only they get the message.
          </>
        ) : (
          "Counting customers…"
        )}
      </p>

      <h2>Send</h2>
      <div className="form-grid">
        <label>
          Send a test to
          <input
            value={testTo}
            onChange={(e) => setTestTo(e.target.value)}
            placeholder={channel === "email" ? "you@example.com" : "10-digit mobile number"}
          />
          <button type="button" onClick={handleTest} disabled={busy || !testTo.trim() || !templateId.trim()}>
            Send test
          </button>
        </label>
        <label>
          Send at (India time; blank = now)
          <input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
          <small className="form-hint">Messages only go out between 10 am and 9 pm. Anything left continues the next day.</small>
        </label>
      </div>

      <div className="form-actions">
        <button type="submit" disabled={busy}>
          Save draft
        </button>
        <button
          type="button"
          onClick={handleSend}
          disabled={busy || !name.trim() || !templateId.trim() || !audience?.reachable || Boolean(channelProblems[channel])}
        >
          {scheduledAt ? "Schedule" : "Send now"}
        </button>
      </div>
    </form>
  );
}
