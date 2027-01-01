"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../../../lib/api";
import { formatIst } from "../../../lib/datetime";
import type { Campaign, CampaignChannel } from "../../../lib/types";
import CampaignForm, { CHANNEL_LABELS } from "../../../components/CampaignForm";

const STATUS: Record<Campaign["status"], { label: string; pill: string }> = {
  draft: { label: "Draft", pill: "pill-inactive" },
  scheduled: { label: "Scheduled", pill: "pill-warning" },
  sending: { label: "Sending", pill: "pill-warning" },
  sent: { label: "Sent", pill: "pill-active" },
  cancelled: { label: "Stopped", pill: "pill-danger" },
};

interface ListResponse {
  campaigns: Campaign[];
  channelProblems: Record<CampaignChannel, string | null>;
}

export default function CampaignsPage() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [editing, setEditing] = useState<Campaign | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.get<ListResponse>("/api/admin/campaigns"));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load campaigns");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Follow one that's going out.
  const active = data?.campaigns.some((c) => c.status === "sending" || c.status === "scheduled") ?? false;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(load, 10_000);
    return () => clearInterval(timer);
  }, [active, load]);

  async function act(action: () => Promise<unknown>) {
    try {
      await action();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    }
  }

  if (editing && data) {
    return (
      <CampaignForm
        campaign={editing === "new" ? null : editing}
        channelProblems={data.channelProblems}
        onDone={() => {
          setEditing(null);
          load();
        }}
        onCancel={() => {
          setEditing(null);
          load();
        }}
      />
    );
  }

  return (
    <div>
      <div className="page-header">
        <h1>Campaigns</h1>
        <button type="button" onClick={() => setEditing("new")} disabled={!data}>
          New campaign
        </button>
      </div>
      <p className="form-hint">
        Offers and news by WhatsApp, SMS or email, sent only to customers who agreed to get them on that channel.
      </p>
      {error && <p className="form-error">{error}</p>}
      {!data ? (
        !error && <p>Loading…</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Channel</th>
                <th>When</th>
                <th>Delivered to provider</th>
                <th>Failed</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.campaigns.map((c) => (
                <tr key={c._id}>
                  <td className="cell-wrap">{c.name}</td>
                  <td>{CHANNEL_LABELS[c.channel]}</td>
                  <td>{formatIst(c.sentAt ?? c.scheduledAt)}</td>
                  <td className="mono">{c.stats.sent}</td>
                  <td className="mono">{c.stats.failed}</td>
                  <td>
                    <span className={`pill ${STATUS[c.status].pill}`}>{STATUS[c.status].label}</span>
                  </td>
                  <td className="row-actions">
                    {c.status === "draft" && (
                      <>
                        <button type="button" onClick={() => setEditing(c)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            window.confirm(`Delete "${c.name}"?`) && act(() => api.delete(`/api/admin/campaigns/${c._id}`))
                          }
                        >
                          Delete
                        </button>
                      </>
                    )}
                    {(c.status === "scheduled" || c.status === "sending") && (
                      <button type="button" onClick={() => act(() => api.post(`/api/admin/campaigns/${c._id}/cancel`))}>
                        {c.status === "scheduled" ? "Unschedule" : "Stop"}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {data.campaigns.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-row">
                    No campaigns yet.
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
