import type { Request, Response } from "express";
import { z } from "zod";
import { CampaignBlast, User, mongoose } from "@gokaido/database";
import { mobileSchema } from "../schemas/auth.schema.js";
import { channelProblem, countAudience, sendCampaignMessage, verifyUnsubscribeKey } from "../services/campaigns.js";

const channelSchema = z.enum(["whatsapp", "sms", "email"]);

const segmentSchema = z.object({
  purchaseHistory: z.enum(["all", "purchased", "never_purchased"]).default("all"),
  rewardTiers: z.array(z.enum(["prime", "elite", "gold"])).default([]),
  inactiveDays: z
    .union([z.literal(""), z.null(), z.coerce.number().int().min(1).max(3650)])
    .optional()
    .transform((v) => v || undefined),
});

const messageSchema = z.object({
  channel: channelSchema,
  templateId: z.string().trim().min(1, "The template is required").max(200),
  variables: z.array(z.string().trim().min(1, "Fill in every variable").max(500)).max(10).default([]),
});

const campaignSchema = messageSchema.extend({
  name: z.string().trim().min(1, "Name is required").max(120),
  segment: segmentSchema,
});

const audienceSchema = z.object({ channel: channelSchema, segment: segmentSchema });
const testSchema = messageSchema.extend({ to: z.string().trim().min(1, "Enter who to send the test to") });
const scheduleSchema = z.object({ scheduledAt: z.coerce.date().optional() });

function parse<S extends z.ZodType>(schema: S, req: Request, res: Response): z.output<S> | null {
  const parsed = schema.safeParse(req.body ?? {});
  if (parsed.success) return parsed.data;
  res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid request" });
  return null;
}

async function findCampaign(req: Request, res: Response) {
  const campaign = mongoose.Types.ObjectId.isValid(req.params.id) ? await CampaignBlast.findById(req.params.id) : null;
  if (!campaign) res.status(404).json({ error: "Campaign not found" });
  return campaign;
}

export async function listCampaigns(_req: Request, res: Response): Promise<void> {
  const campaigns = await CampaignBlast.find().sort({ createdAt: -1 }).limit(200).select("-cursor -leaseUntil").lean();
  const problems = Object.fromEntries(channelSchema.options.map((c) => [c, channelProblem(c)]));
  res.json({ campaigns, channelProblems: problems });
}

/** How many customers match, and how many of them agreed to get offers on the channel. */
export async function previewAudience(req: Request, res: Response): Promise<void> {
  const data = parse(audienceSchema, req, res);
  if (data) res.json(await countAudience(data.channel, data.segment));
}

export async function createCampaign(req: Request, res: Response): Promise<void> {
  const data = parse(campaignSchema, req, res);
  if (!data) return;
  const campaign = await CampaignBlast.create({ ...data, status: "draft", createdBy: req.user!.id });
  res.status(201).json({ campaign });
}

export async function updateCampaign(req: Request, res: Response): Promise<void> {
  const data = parse(campaignSchema, req, res);
  if (!data) return;
  // Draft only, checked in the write itself.
  const campaign = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await CampaignBlast.findOneAndUpdate({ _id: req.params.id, status: "draft" }, { $set: data }, { new: true })
    : null;
  if (!campaign) {
    res.status(400).json({ error: "Only drafts can be edited" });
    return;
  }
  res.json({ campaign });
}

export async function sendTest(req: Request, res: Response): Promise<void> {
  const data = parse(testSchema, req, res);
  if (!data) return;
  const problem = channelProblem(data.channel);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const address = data.channel === "email" ? z.string().email() : mobileSchema;
  if (!address.safeParse(data.to).success) {
    res.status(400).json({ error: data.channel === "email" ? "Enter a valid email" : "Enter a 10-digit mobile number" });
    return;
  }
  const admin = await User.findById(req.user!.id).select("name").lean<{ name?: string } | null>();
  try {
    await sendCampaignMessage(data, {
      _id: new mongoose.Types.ObjectId(req.user!.id),
      name: admin?.name,
      mobile: data.to,
      email: data.to,
    });
    res.json({ ok: true });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : "The test message was refused" });
  }
}

export async function scheduleCampaign(req: Request, res: Response): Promise<void> {
  const data = parse(scheduleSchema, req, res);
  if (!data) return;
  const campaign = await findCampaign(req, res);
  if (!campaign) return;

  const problem = process.env.VERCEL
    ? "Campaigns can only be sent from the live server, not this preview deployment"
    : channelProblem(campaign.channel);
  if (problem) {
    res.status(400).json({ error: problem });
    return;
  }
  const scheduledAt = data.scheduledAt && data.scheduledAt > new Date() ? data.scheduledAt : new Date();
  const updated = await CampaignBlast.findOneAndUpdate(
    { _id: campaign._id, status: "draft" },
    { $set: { status: "scheduled", scheduledAt } },
    { new: true }
  );
  if (!updated) {
    res.status(400).json({ error: "This campaign has already been sent or scheduled" });
    return;
  }
  res.json({ campaign: updated });
}

/** A scheduled campaign goes back to draft; one that's being sent stops where it is. */
export async function cancelCampaign(req: Request, res: Response): Promise<void> {
  const campaign = await findCampaign(req, res);
  if (!campaign) return;
  const updated =
    (await CampaignBlast.findOneAndUpdate(
      { _id: campaign._id, status: "scheduled" },
      { $set: { status: "draft" }, $unset: { scheduledAt: "" } },
      { new: true }
    )) ??
    (await CampaignBlast.findOneAndUpdate(
      { _id: campaign._id, status: "sending" },
      { $set: { status: "cancelled" }, $unset: { leaseUntil: "" } },
      { new: true }
    ));
  if (!updated) {
    res.status(400).json({ error: "There's nothing to stop" });
    return;
  }
  res.json({ campaign: updated });
}

export async function deleteCampaign(req: Request, res: Response): Promise<void> {
  const deleted = mongoose.Types.ObjectId.isValid(req.params.id)
    ? await CampaignBlast.findOneAndDelete({ _id: req.params.id, status: "draft" })
    : null;
  if (!deleted) {
    res.status(400).json({ error: "Only drafts can be deleted" });
    return;
  }
  res.json({ ok: true });
}

/** From the link in a promotional email. The storefront page asks first, so mail scanners opening the link do nothing. */
export async function unsubscribe(req: Request, res: Response): Promise<void> {
  const { u, k } = (req.body ?? {}) as { u?: unknown; k?: unknown };
  if (typeof u !== "string" || typeof k !== "string" || !mongoose.Types.ObjectId.isValid(u) || !verifyUnsubscribeKey(u, k)) {
    res.status(400).json({ error: "This unsubscribe link isn't valid" });
    return;
  }
  await User.updateOne(
    { _id: u, "marketing.email": true },
    { $set: { "marketing.email": false, "marketing.updatedAt": new Date(), "marketing.source": "email_unsubscribe" } }
  );
  res.json({ ok: true });
}
