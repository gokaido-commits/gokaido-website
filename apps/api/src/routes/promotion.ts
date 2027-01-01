import express, { Router } from "express";
import {
  deleteFlashSale,
  deletePromotion,
  getLivePromotions,
  listFlashSales,
  listPromotions,
  saveFlashSale,
  savePromotion,
} from "../controllers/promotion.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

// Public: the storefront's announcement bar and popup.
export const promotionRouter: express.Router = Router();
promotionRouter.get("/live", getLivePromotions);

export const adminPromotionRouter: express.Router = Router();
adminPromotionRouter.use(requireAuth, requireRole("admin", "superadmin"));
adminPromotionRouter.get("/", listPromotions);
adminPromotionRouter.post("/", savePromotion);
adminPromotionRouter.put("/:id", savePromotion);
adminPromotionRouter.delete("/:id", deletePromotion);

export const adminFlashSaleRouter: express.Router = Router();
adminFlashSaleRouter.use(requireAuth, requireRole("admin", "superadmin"));
adminFlashSaleRouter.get("/", listFlashSales);
adminFlashSaleRouter.post("/", saveFlashSale);
adminFlashSaleRouter.put("/:id", saveFlashSale);
adminFlashSaleRouter.delete("/:id", deleteFlashSale);
