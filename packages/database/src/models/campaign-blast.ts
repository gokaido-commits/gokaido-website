import { mongoose } from "../client.js";

export type CampaignChannel = "whatsapp" | "sms" | "email";
export type CampaignStatus = "draft" | "scheduled" | "sending" | "sent" | "cancelled";

// Who a campaign goes to. Filters are combined (AND). Customers who haven't
// opted in to offers on the channel are always left out.
export interface ICampaignSegment {
  purchaseHistory: "all" | "purchased" | "never_purchased";
  // Empty = every tier.
  rewardTiers: string[];
  // Only customers whose last paid order is older than this.
  inactiveDays?: number;
}

export interface ICampaignBlast {
  name: string;
  channel: CampaignChannel;
  segment: ICampaignSegment;

  // Promotional messages must use a pre-approved template: a WhatsApp template
  // name, an MSG91 Flow (SMS) template ID, or an MSG91 email template ID.
  templateId: string;
  // Values for the template's variables, in order. "{{name}}" is replaced with
  // the customer's first name.
  variables: string[];

  scheduledAt?: Date;
  startedAt?: Date;
  sentAt?: Date;
  status: CampaignStatus;

  // Customers are worked through in _id order; this is the last one handled.
  // Moved before each batch goes out, so a crash can skip a few people but
  // never messages anyone twice.
  cursor?: mongoose.Types.ObjectId;
  // Held by the API instance that's sending; an expired one can be taken over.
  leaseUntil?: Date;

  stats: {
    sent: number;
    failed: number;
  };

  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const campaignBlastSchema = new mongoose.Schema<ICampaignBlast>(
  {
    name: { type: String, required: true, trim: true },
    channel: { type: String, required: true, enum: ["whatsapp", "sms", "email"] },

    segment: {
      purchaseHistory: {
        type: String,
        enum: ["all", "purchased", "never_purchased"],
        default: "all",
      },
      rewardTiers: [String],
      inactiveDays: Number,
    },

    templateId: { type: String, required: true, trim: true },
    variables: [String],

    scheduledAt: Date,
    startedAt: Date,
    sentAt: Date,
    status: {
      type: String,
      enum: ["draft", "scheduled", "sending", "sent", "cancelled"],
      default: "draft",
    },

    cursor: mongoose.Schema.Types.ObjectId,
    leaseUntil: Date,

    stats: {
      sent: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
    },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

campaignBlastSchema.index({ status: 1, scheduledAt: 1 });

export const CampaignBlast =
  mongoose.models.CampaignBlast ??
  mongoose.model<ICampaignBlast>("CampaignBlast", campaignBlastSchema);
