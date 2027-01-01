// Promotional campaigns (WhatsApp, SMS, email) to customers who opted in to
// offers on that channel. Messages are pre-approved templates, as WhatsApp and
// Indian SMS rules require. Sent in the background by an in-process sweep, so
// this needs a long-running server (not Vercel).

import { createHmac, timingSafeEqual } from "node:crypto";
import {
  CampaignBlast,
  Notification,
  Order,
  User,
  mongoose,
  type CampaignChannel,
  type ICampaignBlast,
  type ICampaignSegment,
} from "@gokaido/database";
import { tierForSpend, tierWindowStart } from "../utils/rewardPoints.js";
import { isMsg91Configured, sendFlowSms, sendTemplateEmail } from "./msg91.js";
import { isWhatsAppConfigured, sendWhatsAppTemplate } from "./whatsapp.js";

const SITE_URL = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SWEEP_INTERVAL_MS = 30_000;
const LEASE_MS = 2 * 60 * 1000;
const BATCH_SIZE = 10;
// Promotional SMS may only go out 10:00-21:00 in India; same for the rest.
const FROM_HOUR = 10;
const TO_HOUR = 21;

/** Why this channel can't send, or null if it can. */
export function channelProblem(channel: CampaignChannel): string | null {
  if (channel === "whatsapp") return isWhatsAppConfigured() ? null : "WhatsApp isn't connected yet";
  if (!isMsg91Configured()) return "MSG91 isn't connected yet";
  if (channel === "email" && !(process.env.MSG91_EMAIL_FROM && process.env.MSG91_EMAIL_DOMAIN)) {
    return "The email sender isn't set up in MSG91 yet";
  }
  return null;
}

// ---------------------------------------------------------------------------
// Audience
// ---------------------------------------------------------------------------

type Recipient = { _id: mongoose.Types.ObjectId; name?: string; mobile?: string; email?: string };

/** Customers who match the segment, whether or not they opted in. */
async function segmentFilter(segment: ICampaignSegment): Promise<Record<string, unknown>> {
  const filter: Record<string, unknown> = { role: "customer", isActive: { $ne: false } };
  const needsOrders = segment.purchaseHistory !== "all" || segment.rewardTiers.length > 0 || segment.inactiveDays;
  if (!needsOrders) return filter;

  const now = new Date();
  const buyers = await Order.aggregate<{ _id: mongoose.Types.ObjectId; lastPaidAt: Date; yearSpend: number }>([
    { $match: { user: { $exists: true, $ne: null }, "payment.status": "paid", status: { $ne: "cancelled" } } },
    {
      $group: {
        _id: "$user",
        lastPaidAt: { $max: "$payment.paidAt" },
        // Same rule as the membership tier (services/rewards.ts eligibleSpend).
        yearSpend: {
          $sum: {
            $cond: [
              { $gte: ["$payment.paidAt", tierWindowStart(now)] },
              { $max: [{ $subtract: ["$subtotal", { $ifNull: ["$couponDiscount", 0] }] }, 0] },
              0,
            ],
          },
        },
      },
    },
  ]);

  const tiers = new Set(segment.rewardTiers);
  const quietSince = segment.inactiveDays ? new Date(now.getTime() - segment.inactiveDays * 86_400_000) : null;
  const fits = (spend: number, lastPaidAt: Date | null) =>
    (tiers.size === 0 || tiers.has(tierForSpend(spend).tier)) &&
    (!quietSince || (lastPaidAt !== null && lastPaidAt < quietSince));

  const matching = buyers.filter((b) => fits(b.yearSpend, b.lastPaidAt)).map((b) => b._id);
  // Someone who never bought anything is on the lowest tier.
  const includeNonBuyers = segment.purchaseHistory !== "purchased" && fits(0, null);
  const includeBuyers = segment.purchaseHistory !== "never_purchased";
  if (includeBuyers && includeNonBuyers) {
    const excluded = new Set(matching.map(String));
    filter._id = { $nin: buyers.filter((b) => !excluded.has(String(b._id))).map((b) => b._id) };
  } else if (includeBuyers) filter._id = { $in: matching };
  else filter._id = includeNonBuyers ? { $nin: buyers.map((b) => b._id) } : { $in: [] };
  return filter;
}

function consentFilter(channel: CampaignChannel): Record<string, unknown> {
  return {
    [`marketing.${channel}`]: true,
    [`notifications.${channel}`]: { $ne: false },
    [channel === "email" ? "email" : "mobile"]: { $type: "string", $ne: "" },
  };
}

export async function countAudience(channel: CampaignChannel, segment: ICampaignSegment) {
  const filter = await segmentFilter(segment);
  const [matching, reachable] = await Promise.all([
    User.countDocuments(filter),
    User.countDocuments({ $and: [filter, consentFilter(channel)] }),
  ]);
  return { matching, reachable };
}

// ---------------------------------------------------------------------------
// Unsubscribe link (email)
// ---------------------------------------------------------------------------

function unsubscribeKey(userId: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Missing required env var: JWT_SECRET");
  return createHmac("sha256", secret).update(`unsubscribe:${userId}`).digest("hex").slice(0, 40);
}

export function verifyUnsubscribeKey(userId: string, key: string): boolean {
  const expected = Buffer.from(unsubscribeKey(userId));
  const received = Buffer.from(key);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

type Message = Pick<ICampaignBlast, "channel" | "templateId" | "variables">;

/** Sends one message. Returns the provider's id where there is one; throws if it was refused. */
export async function sendCampaignMessage(message: Message, to: Recipient): Promise<string | undefined> {
  const firstName = to.name?.trim().split(/\s+/)[0] || "there";
  const values = message.variables.map((v) => v.replace(/\{\{\s*name\s*\}\}/gi, firstName));
  if (message.channel === "whatsapp") return sendWhatsAppTemplate(to.mobile!, message.templateId, values);

  // Same numbering as the order templates: ##var1##, ##var2##, …
  const vars = Object.fromEntries(values.map((v, i) => [`var${i + 1}`, v]));
  if (message.channel === "sms") await sendFlowSms(to.mobile!, message.templateId, vars);
  else {
    await sendTemplateEmail({ email: to.email!, name: to.name }, message.templateId, {
      ...vars,
      name: firstName,
      unsubscribeUrl: `${SITE_URL}/unsubscribe?u=${to._id}&k=${unsubscribeKey(String(to._id))}`,
    });
  }
  return undefined;
}

function isSendingHour(now: Date): boolean {
  const hour = new Date(now.getTime() + 5.5 * 60 * 60 * 1000).getUTCHours();
  return hour >= FROM_HOUR && hour < TO_HOUR;
}

/** Sends whatever is due. Safe on several instances: a campaign is only worked on by the one holding its lease. */
export async function runCampaigns(now: () => Date = () => new Date()): Promise<void> {
  while (isSendingHour(now())) {
    const at = now();
    const campaign = await CampaignBlast.findOneAndUpdate(
      {
        $or: [
          { status: "scheduled", scheduledAt: { $lte: at } },
          // The instance that was sending it stopped.
          { status: "sending", $or: [{ leaseUntil: null }, { leaseUntil: { $lt: at } }] },
        ],
      },
      [
        {
          $set: {
            status: "sending",
            leaseUntil: new Date(at.getTime() + LEASE_MS),
            startedAt: { $ifNull: ["$startedAt", at] },
          },
        },
      ],
      { new: true, sort: { scheduledAt: 1 } }
    ).lean<(ICampaignBlast & { _id: mongoose.Types.ObjectId }) | null>();
    if (!campaign) return;
    await sendCampaign(campaign, now);
  }
}

async function sendCampaign(
  campaign: ICampaignBlast & { _id: mongoose.Types.ObjectId },
  now: () => Date
): Promise<void> {
  const stillSending = { _id: campaign._id, status: "sending" };

  // Lost credentials: hold on to it rather than failing everyone.
  if (channelProblem(campaign.channel)) return;
  const audience = { $and: [await segmentFilter(campaign.segment), consentFilter(campaign.channel)] };
  let { cursor } = campaign;

  for (;;) {
    if (!isSendingHour(now())) {
      // Carries on in the morning.
      await CampaignBlast.updateOne(stillSending, { $unset: { leaseUntil: "" } });
      return;
    }
    const batch = await User.find(cursor ? { $and: [audience, { _id: { $gt: cursor } }] } : audience)
      .select("name mobile email")
      .sort({ _id: 1 })
      .limit(BATCH_SIZE)
      .lean<Recipient[]>();
    if (batch.length === 0) {
      await CampaignBlast.updateOne(stillSending, {
        $set: { status: "sent", sentAt: now() },
        $unset: { leaseUntil: "" },
      });
      return;
    }

    // Claimed before sending, and refused once an admin cancels.
    const previous = cursor;
    cursor = batch.at(-1)!._id;
    const claimed = await CampaignBlast.updateOne(
      { ...stillSending, cursor: previous ?? null },
      { $set: { cursor, leaseUntil: new Date(now().getTime() + LEASE_MS) } }
    );
    if (claimed.modifiedCount === 0) return;

    const results = await Promise.all(batch.map((to) => deliver(campaign, to)));
    const sent = results.filter(Boolean).length;
    await CampaignBlast.updateOne(
      { _id: campaign._id },
      { $inc: { "stats.sent": sent, "stats.failed": results.length - sent } }
    );
  }
}

async function deliver(campaign: ICampaignBlast & { _id: unknown }, to: Recipient): Promise<boolean> {
  const log = {
    user: to._id,
    channel: campaign.channel,
    type: "promotional",
    to: campaign.channel === "email" ? to.email : to.mobile,
    body: campaign.templateId,
    metadata: { campaign: String(campaign._id) },
  };
  let result: { status: "sent"; sentAt: Date; externalId?: string } | { status: "failed"; error: string };
  try {
    result = { status: "sent", externalId: await sendCampaignMessage(campaign, to), sentAt: new Date() };
  } catch (err) {
    result = { status: "failed", error: err instanceof Error ? err.message : String(err) };
  }
  // The message is out either way; a lost log line mustn't stop the campaign.
  await Notification.create({ ...log, ...result }).catch((err) => console.error("[campaigns] log failed:", err));
  return result.status === "sent";
}

export function startCampaignSweep(): void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await runCampaigns();
    } catch (err) {
      console.error("Campaign sweep failed:", err);
    } finally {
      running = false;
    }
  };
  void run();
  setInterval(run, SWEEP_INTERVAL_MS).unref();
}
