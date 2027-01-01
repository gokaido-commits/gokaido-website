import type { Request, Response } from "express";
import { z } from "zod";
import { getInvoiceSettings, saveInvoiceSettings } from "@gokaido/database";
import { invoiceSettingsComplete } from "../services/invoice.js";

const text = (max: number) => z.string().trim().max(max).default("");

const settingsSchema = z.object({
  legalName: text(200),
  address: text(500),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])?$/, "That doesn't look like a valid 15-character GSTIN")
    .default(""),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]).default(""),
  phone: text(40),
  // GST caps invoice numbers at 16 characters: 3 + "/26-27/" + 5 digits = 15.
  numberPrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{1,3}$/, "The number prefix must be 1-3 letters or digits"),
  defaultHsnCode: z.string().trim().regex(/^(\d{4}|\d{6}|\d{8})?$/, "HSN code must be 4, 6 or 8 digits").default(""),
  defaultGstRate: z.union([z.literal(""), z.null(), z.coerce.number().min(0).max(40, "GST rate must be 0-40%")]).default(""),
  footerNote: text(500),
});

const respond = (res: Response, settings: Awaited<ReturnType<typeof getInvoiceSettings>>) =>
  res.json({ settings: settings ?? { numberPrefix: "GKD" }, complete: invoiceSettingsComplete(settings) });

export async function getSettings(_req: Request, res: Response): Promise<void> {
  respond(res, await getInvoiceSettings());
}

export async function updateSettings(req: Request, res: Response): Promise<void> {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? "Invalid settings" });
    return;
  }
  const entries = Object.entries(parsed.data);
  const isEmpty = (v: unknown) => v === "" || v === null;
  respond(
    res,
    await saveInvoiceSettings(
      Object.fromEntries(entries.filter(([, v]) => !isEmpty(v))),
      Object.fromEntries(entries.filter(([, v]) => isEmpty(v)).map(([k]) => [k, "" as const]))
    )
  );
}
