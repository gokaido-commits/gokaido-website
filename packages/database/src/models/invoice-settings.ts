import { mongoose } from "../client.js";

// Seller details printed on GST invoices. Singleton. Until legalName, address,
// gstin and a default HSN/rate are filled in, no invoice can be issued.
export interface IInvoiceSettings {
  legalName?: string;
  address?: string;
  // First two digits are the seller's GST state code, which decides CGST+SGST
  // vs IGST.
  gstin?: string;
  email?: string;
  phone?: string;
  // Start of every invoice number, e.g. "GKD" → GKD/26-27/00001.
  numberPrefix: string;
  // Used for products without their own hsnCode / gstRate.
  defaultHsnCode?: string;
  defaultGstRate?: number;
  // Printed at the foot of the invoice.
  footerNote?: string;
  updatedAt: Date;
}

const invoiceSettingsSchema = new mongoose.Schema<IInvoiceSettings>(
  {
    legalName: { type: String, trim: true },
    address: { type: String, trim: true },
    gstin: { type: String, trim: true, uppercase: true },
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    numberPrefix: { type: String, trim: true, uppercase: true, default: "GKD" },
    defaultHsnCode: { type: String, trim: true },
    defaultGstRate: { type: Number, min: 0, max: 40 },
    footerNote: { type: String, trim: true },
  },
  { timestamps: true }
);

export const InvoiceSettings =
  mongoose.models.InvoiceSettings ??
  mongoose.model<IInvoiceSettings>("InvoiceSettings", invoiceSettingsSchema);

const SINGLETON_ID = new mongoose.Types.ObjectId("000000000000000000000001");

export async function getInvoiceSettings(): Promise<IInvoiceSettings | null> {
  return InvoiceSettings.findById(SINGLETON_ID).lean<IInvoiceSettings | null>();
}

export async function saveInvoiceSettings(
  set: Partial<IInvoiceSettings>,
  unset: Record<string, "">
): Promise<IInvoiceSettings | null> {
  return InvoiceSettings.findByIdAndUpdate(
    SINGLETON_ID,
    { $set: set, ...(Object.keys(unset).length > 0 && { $unset: unset }) },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  ).lean<IInvoiceSettings | null>();
}
