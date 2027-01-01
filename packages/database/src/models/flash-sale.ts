import { mongoose } from "../client.js";

export type FlashSaleScope = "all" | "categories" | "products";

// A time-boxed "X% off". Nothing is written to products: the API works the
// sale price out whenever it reads a price (apps/api/src/services/flashSales.ts),
// so a sale starts and ends by itself and can't leave prices behind.
export interface IFlashSale {
  name: string;
  discountPercent: number;
  scope: FlashSaleScope;
  // Category slugs, when scope is "categories".
  categories: string[];
  // When scope is "products".
  products: mongoose.Types.ObjectId[];
  startsAt: Date;
  endsAt: Date;
  // Show the countdown bar at the top of the storefront while it runs.
  showBar: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const flashSaleSchema = new mongoose.Schema<IFlashSale>(
  {
    name: { type: String, required: true, trim: true },
    discountPercent: { type: Number, required: true, min: 1, max: 90 },
    scope: { type: String, enum: ["all", "categories", "products"], required: true },
    categories: [{ type: String }],
    products: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    showBar: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

flashSaleSchema.index({ isActive: 1, endsAt: 1 });

export const FlashSale =
  mongoose.models.FlashSale ?? mongoose.model<IFlashSale>("FlashSale", flashSaleSchema);
