import { mongoose } from "../client.js";

export type PromotionKind = "bar" | "popup";

// A storefront announcement: the thin bar above the navbar, or a popup.
// Messaging only. Price changes come from FlashSale, codes from Coupon.
export interface IPromotion {
  kind: PromotionKind;
  // Bar: the whole message. Popup: the heading.
  title: string;
  // Popup only.
  text?: string;
  image?: string;
  couponCode?: string;
  buttonLabel?: string;
  // A path on the site ("/best-sellers") or a full https URL.
  buttonUrl?: string;
  // Popup only: seconds on the page before it opens, and whether it opens
  // anywhere or just on the homepage.
  delaySeconds: number;
  homepageOnly: boolean;
  // Counts down to endsAt.
  showCountdown: boolean;
  startsAt?: Date;
  endsAt?: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const promotionSchema = new mongoose.Schema<IPromotion>(
  {
    kind: { type: String, enum: ["bar", "popup"], required: true },
    title: { type: String, required: true, trim: true },
    text: { type: String, trim: true },
    image: String,
    couponCode: { type: String, trim: true, uppercase: true },
    buttonLabel: { type: String, trim: true },
    buttonUrl: { type: String, trim: true },
    delaySeconds: { type: Number, default: 5, min: 0, max: 120 },
    homepageOnly: { type: Boolean, default: false },
    showCountdown: { type: Boolean, default: false },
    startsAt: Date,
    endsAt: Date,
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

promotionSchema.index({ isActive: 1, kind: 1, createdAt: -1 });

export const Promotion =
  mongoose.models.Promotion ?? mongoose.model<IPromotion>("Promotion", promotionSchema);
