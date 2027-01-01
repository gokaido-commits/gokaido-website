import express, { Router } from "express";
import {
  cancelCampaign,
  createCampaign,
  deleteCampaign,
  listCampaigns,
  previewAudience,
  scheduleCampaign,
  sendTest,
  unsubscribe,
  updateCampaign,
} from "../controllers/campaign.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

export const unsubscribeRouter: express.Router = Router();
unsubscribeRouter.post("/", unsubscribe);

const router: express.Router = Router();

router.use(requireAuth, requireRole("admin", "superadmin"));
router.get("/", listCampaigns);
router.post("/", createCampaign);
router.post("/audience", previewAudience);
router.post("/test", sendTest);
router.put("/:id", updateCampaign);
router.delete("/:id", deleteCampaign);
router.post("/:id/send", scheduleCampaign);
router.post("/:id/cancel", cancelCampaign);

export default router;
