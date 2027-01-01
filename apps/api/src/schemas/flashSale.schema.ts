import { z } from "zod";

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid product id");

export const flashSaleSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(80),
    discountPercent: z.coerce.number().min(1, "Discount must be 1-90%").max(90, "Discount must be 1-90%"),
    scope: z.enum(["all", "categories", "products"]),
    categories: z.array(z.string().trim().min(1)).max(100).default([]),
    products: z.array(objectId).max(500).default([]),
    startsAt: z.coerce.date({ message: "Start time is required" }),
    endsAt: z.coerce.date({ message: "End time is required" }),
    showBar: z.boolean().default(true),
    isActive: z.boolean().default(true),
  })
  .refine((s) => s.endsAt > s.startsAt, { message: "The sale must end after it starts" })
  .refine((s) => s.scope !== "categories" || s.categories.length > 0, { message: "Pick at least one category" })
  .refine((s) => s.scope !== "products" || s.products.length > 0, { message: "Pick at least one product" });
