import express, { Router } from "express";
import { getSettings, updateSettings } from "../controllers/invoiceSettings.controller.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router: express.Router = Router();

router.use(requireAuth, requireRole("admin", "superadmin"));
router.get("/", getSettings);
router.put("/", updateSettings);

export default router;
