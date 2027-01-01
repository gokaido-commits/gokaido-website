import type { Request, Response } from "express";
import { FlashSale, Promotion, mongoose, type IPromotion } from "@gokaido/database";
import { flashSaleSchema } from "../schemas/flashSale.schema.js";
import { promotionSchema } from "../schemas/promotion.schema.js";
import { getLiveSales, invalidateFlashSales } from "../services/flashSales.js";
import { PRICE_TAGS, livePromotionFilter, refreshStorefront } from "../services/storefrontCache.js";

/** Public: what the storefront shows now. One bar (a flash sale's first) and one popup at a time; the newest wins. */
export async function getLivePromotions(_req: Request, res: Response): Promise<void> {
  const now = new Date();
  const [sales, promotions] = await Promise.all([
    getLiveSales(now),
    Promotion.find(livePromotionFilter(now))
      .select("-isActive -createdAt -updatedAt -__v")
      .sort({ createdAt: -1 })
      .lean<IPromotion[]>(),
  ]);

  const sale = sales.filter((s) => s.showBar).sort((a, b) => b.discountPercent - a.discountPercent)[0];
  res.json({
    bar: sale
      ? {
          _id: `sale-${sale.id}`,
          kind: "bar",
          title: `${sale.name}: ${sale.scope === "all" ? "" : "up to "}${sale.discountPercent}% off`,
          buttonLabel: "Shop the sale",
          buttonUrl: "/sale",
          showCountdown: true,
          endsAt: sale.endsAt,
        }
      : (promotions.find((p) => p.kind === "bar") ?? null),
    popup: promotions.find((p) => p.kind === "popup") ?? null,
  });
}

function validId(req: Request, res: Response): boolean {
  if (mongoose.Types.ObjectId.isValid(req.params.id)) return true;
  res.status(400).json({ error: "Invalid id" });
  return false;
}

// Saves send the whole form, so an update replaces the document: fields that
// were cleared are gone rather than left behind.

export async function listPromotions(_req: Request, res: Response): Promise<void> {
  res.json({ promotions: await Promotion.find().sort({ createdAt: -1 }).limit(200).lean() });
}

export async function savePromotion(req: Request, res: Response): Promise<void> {
  if (req.params.id && !validId(req, res)) return;
  const parsed = promotionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid promotion" });
    return;
  }
  const promotion = req.params.id
    ? await Promotion.findById(req.params.id)
    : new Promotion();
  if (!promotion) {
    res.status(404).json({ error: "Promotion not found" });
    return;
  }
  for (const key of ["text", "image", "couponCode", "buttonLabel", "buttonUrl", "startsAt", "endsAt"] as const) {
    promotion.set(key, parsed.data[key]);
  }
  promotion.set(Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined)));
  await promotion.save();
  await refreshStorefront("promotions");
  res.status(req.params.id ? 200 : 201).json({ promotion });
}

export async function deletePromotion(req: Request, res: Response): Promise<void> {
  if (!validId(req, res)) return;
  if (!(await Promotion.findByIdAndDelete(req.params.id))) {
    res.status(404).json({ error: "Promotion not found" });
    return;
  }
  await refreshStorefront("promotions");
  res.json({ ok: true });
}

export async function listFlashSales(_req: Request, res: Response): Promise<void> {
  const flashSales = await FlashSale.find()
    .sort({ startsAt: -1 })
    .limit(200)
    .populate({ path: "products", select: "name slug sport category cardImage images isActive" })
    .lean();
  res.json({ flashSales });
}

export async function saveFlashSale(req: Request, res: Response): Promise<void> {
  if (req.params.id && !validId(req, res)) return;
  const parsed = flashSaleSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid flash sale" });
    return;
  }
  const data = {
    ...parsed.data,
    categories: parsed.data.scope === "categories" ? parsed.data.categories : [],
    products: parsed.data.scope === "products" ? parsed.data.products : [],
  };
  const flashSale = req.params.id
    ? await FlashSale.findByIdAndUpdate(req.params.id, { $set: data }, { new: true })
    : await FlashSale.create(data);
  if (!flashSale) {
    res.status(404).json({ error: "Flash sale not found" });
    return;
  }
  invalidateFlashSales();
  await refreshStorefront(...PRICE_TAGS);
  res.status(req.params.id ? 200 : 201).json({ flashSale });
}

export async function deleteFlashSale(req: Request, res: Response): Promise<void> {
  if (!validId(req, res)) return;
  if (!(await FlashSale.findByIdAndDelete(req.params.id))) {
    res.status(404).json({ error: "Flash sale not found" });
    return;
  }
  invalidateFlashSales();
  await refreshStorefront(...PRICE_TAGS);
  res.json({ ok: true });
}
