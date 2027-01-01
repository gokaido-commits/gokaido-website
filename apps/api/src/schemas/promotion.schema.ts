import { z } from "zod";
import { isOwnPublicUrl } from "../services/s3.js";

// "" from the admin form means "not set"; saves replace the whole document,
// so those fields are simply dropped.
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);

const optionalDate = z
  .union([z.literal(""), z.null(), z.coerce.date()])
  .optional()
  .transform((v) => v || undefined);

export const promotionSchema = z
  .object({
    kind: z.enum(["bar", "popup"]),
    title: z.string().trim().min(1, "Text is required").max(160),
    text: optionalText(600),
    image: optionalText(500).refine((v) => !v || isOwnPublicUrl(v), "Must be an uploaded image"),
    couponCode: optionalText(50).transform((v) => v?.toUpperCase()),
    buttonLabel: optionalText(40),
    // A site path, or an https link. Never javascript: or protocol-relative.
    buttonUrl: optionalText(500).refine(
      (v) => !v || /^\/(?![/\\])/.test(v) || /^https:\/\//i.test(v),
      "The link must start with / or https://"
    ),
    delaySeconds: z.coerce.number().int().min(0).max(120).default(5),
    homepageOnly: z.boolean().default(false),
    showCountdown: z.boolean().default(false),
    startsAt: optionalDate,
    endsAt: optionalDate,
    isActive: z.boolean().default(true),
  })
  .refine((p) => !p.startsAt || !p.endsAt || p.endsAt > p.startsAt, { message: "It must end after it starts" })
  .refine((p) => !p.showCountdown || p.endsAt, { message: "A countdown needs an end time" })
  .refine((p) => !p.buttonLabel || p.buttonUrl, { message: "The button needs a link" });
