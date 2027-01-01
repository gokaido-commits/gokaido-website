// GST invoices. Issued once per order, when it ships or when the team first
// downloads it, and frozen on the order; the PDF is drawn from that copy each
// time it's asked for.

import { createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";
import PDFDocument from "pdfkit";
import {
  Order,
  Product,
  getInvoiceSettings,
  mongoose,
  nextSequence,
  type IInvoiceLine,
  type IInvoiceSettings,
  type IOrder,
  type IOrderInvoice,
} from "@gokaido/database";
import { financialYear, isIntraState, placeOfSupply, splitTax, spreadDiscount } from "../utils/gst.js";

/** The reason is written for the admin. */
export class InvoiceUnavailableError extends Error {}

const API_PUBLIC_URL = (process.env.API_PUBLIC_URL ?? "http://localhost:3001").replace(/\/$/, "");

export function canInvoice(order: Pick<IOrder, "payment" | "status">): boolean {
  return order.payment.status === "paid" && order.status !== "cancelled";
}

export function invoiceSettingsComplete(s: IInvoiceSettings | null): boolean {
  return Boolean(s?.legalName && s.address && s.gstin && s.defaultHsnCode && s.defaultGstRate != null);
}

async function buildLines(order: IOrder, settings: IInvoiceSettings): Promise<IInvoiceLine[]> {
  const products = await Product.find({ _id: { $in: order.items.map((i) => i.product) } })
    .select("hsnCode gstRate")
    .lean<{ _id: unknown; hsnCode?: string; gstRate?: number | null }[]>();
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const intraState = isIntraState(settings.gstin!, order.shippingAddress);

  // Old orders could also have points taken off the bill (rewardPointsValue).
  const discount = (order.couponDiscount ?? 0) + (order.rewardPointsValue ?? 0);
  const totals = spreadDiscount(order.items.map((i) => i.totalPrice), discount);

  const lines = order.items.map((item, i): IInvoiceLine => {
    const product = byId.get(String(item.product));
    const gstRate = product?.gstRate ?? settings.defaultGstRate!;
    return {
      description: `${item.productName} (${item.variantColor}, ${item.variantSize})`,
      sku: item.variantSku,
      hsnCode: product?.hsnCode || settings.defaultHsnCode!,
      quantity: item.quantity,
      total: totals[i]!,
      gstRate,
      ...splitTax(totals[i]!, gstRate, intraState),
      ...(item.isGift && { isGift: true }),
    };
  });

  // Delivery sold with goods is taxed like the goods, at the highest rate among them.
  if (order.deliveryCharge > 0) {
    const gstRate = Math.max(...lines.map((l) => l.gstRate));
    lines.push({
      description: "Delivery",
      hsnCode: "9968",
      quantity: 1,
      total: order.deliveryCharge,
      gstRate,
      ...splitTax(order.deliveryCharge, gstRate, intraState),
    });
  }
  return lines;
}

/** Returns the order's invoice, issuing it if there isn't one yet. Safe to call at the same time from two requests. */
export async function issueInvoice(orderId: mongoose.Types.ObjectId): Promise<IOrderInvoice> {
  const settings = await getInvoiceSettings();
  const session = await mongoose.startSession();
  try {
    let invoice!: IOrderInvoice;
    await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session).lean<IOrder | null>();
      if (!order) throw new InvoiceUnavailableError("Order not found");
      if (order.invoice) {
        invoice = order.invoice;
        return;
      }
      if (!canInvoice(order)) throw new InvoiceUnavailableError("Only paid orders can have an invoice");
      if (!settings || !invoiceSettingsComplete(settings)) {
        throw new InvoiceUnavailableError("Fill in the store's GST details in Invoice settings first");
      }

      const issuedAt = new Date();
      const year = financialYear(issuedAt);
      const lines = await buildLines(order, settings);
      // In the transaction: if saving fails, the number is given back, so the
      // series has no gaps. It restarts each financial year.
      const seq = await nextSequence(`invoice:${settings.numberPrefix}:${year}`, session);
      invoice = {
        number: `${settings.numberPrefix}/${year}/${String(seq).padStart(5, "0")}`,
        issuedAt,
        seller: {
          legalName: settings.legalName!,
          address: settings.address!,
          gstin: settings.gstin!,
          email: settings.email,
          phone: settings.phone,
          footerNote: settings.footerNote,
        },
        placeOfSupply: placeOfSupply(order.shippingAddress),
        lines,
      };
      await Order.updateOne({ _id: orderId }, { $set: { invoice } }, { session });
    });
    return invoice;
  } finally {
    await session.endSession();
  }
}

function invoiceKey(orderId: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Missing required env var: JWT_SECRET");
  return createHmac("sha256", secret).update(`invoice:${orderId}`).digest("hex").slice(0, 40);
}

export function verifyInvoiceKey(orderId: string, key: string): boolean {
  const expected = Buffer.from(invoiceKey(orderId));
  const received = Buffer.from(key);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/** Login-free download link, for the invoice email. */
export function invoiceUrl(orderId: unknown): string {
  return `${API_PUBLIC_URL}/api/orders/${orderId}/invoice/${invoiceKey(String(orderId))}`;
}

// ---------------------------------------------------------------------------
// PDF
// ---------------------------------------------------------------------------

// Hind has Latin, Devanagari and ₹; Hind Madurai adds Tamil. apps/api/assets
// sits at the same depth from src/services and dist/services.
const FONT_DIR = path.join(__dirname, "../../assets/fonts");
const MARGIN = 40;
const PAGE_WIDTH = 595.28;
const PAGE_BOTTOM = 841.89 - MARGIN;
const CONTENT_WIDTH = PAGE_WIDTH - 2 * MARGIN;
const GREY = "#666666";
const RULE = "#cccccc";

const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const hasTamil = (s: string) => /[\u0B80-\u0BFF]/.test(s);

type Column = { title: string; width: number; align: "left" | "right" | "center"; value: (l: IInvoiceLine, i: number) => string };

export async function renderInvoicePdf(order: Pick<IOrder, "orderNumber" | "createdAt" | "shippingAddress" | "status" | "invoice" | "payment" | "total" | "rewardPointsUsed">): Promise<Buffer> {
  const invoice = order.invoice!;
  const { seller, lines } = invoice;
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    info: { Title: `Tax invoice ${invoice.number}`, Author: seller.legalName },
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  doc.registerFont("regular", path.join(FONT_DIR, "Hind-Regular.ttf"));
  doc.registerFont("bold", path.join(FONT_DIR, "Hind-Bold.ttf"));
  doc.registerFont("tamil", path.join(FONT_DIR, "HindMadurai-Regular.ttf"));

  const style = (text: string, size: number, bold = false, color = "#111111") =>
    doc.font(hasTamil(text) ? "tamil" : bold ? "bold" : "regular").fontSize(size).fillColor(color);
  const write = (text: string, x: number, y: number, width: number, opts: { size?: number; bold?: boolean; color?: string; align?: "left" | "right" | "center" } = {}) => {
    style(text, opts.size ?? 9, opts.bold, opts.color).text(text, x, y, { width, align: opts.align ?? "left" });
    return doc.y;
  };
  const rule = (y: number) => doc.moveTo(MARGIN, y).lineTo(PAGE_WIDTH - MARGIN, y).lineWidth(0.6).strokeColor(RULE).stroke();
  const date = (d: Date) =>
    new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

  // Header: seller on the left, invoice details on the right.
  const half = CONTENT_WIDTH / 2 - 10;
  const right = MARGIN + CONTENT_WIDTH / 2 + 10;
  let left = write(seller.legalName, MARGIN, MARGIN, half, { size: 14, bold: true });
  left = write(seller.address, MARGIN, left, half);
  left = write(`GSTIN: ${seller.gstin}`, MARGIN, left, half, { bold: true });
  const contact = [seller.phone, seller.email].filter(Boolean).join("  |  ");
  if (contact) left = write(contact, MARGIN, left, half);

  let y = write("TAX INVOICE", right, MARGIN, half, { size: 14, bold: true, align: "right" });
  for (const [label, value] of [
    ["Invoice no.", invoice.number],
    ["Invoice date", date(invoice.issuedAt)],
    ["Order no.", order.orderNumber],
    ["Order date", date(order.createdAt)],
    ["Place of supply", invoice.placeOfSupply],
  ] as const) {
    write(label, right, y, 80, { color: GREY });
    y = write(value, right + 84, y, half - 84, { align: "right" });
  }
  if (order.status === "cancelled") {
    y = write("ORDER CANCELLED", right, y + 2, half, { size: 11, bold: true, color: "#c8102e", align: "right" });
  }

  y = Math.max(left, y) + 10;
  rule(y);
  y += 10;

  const ship = order.shippingAddress;
  y = write("Bill to / Ship to", MARGIN, y, CONTENT_WIDTH, { color: GREY });
  y = write(ship.name, MARGIN, y, CONTENT_WIDTH, { bold: true });
  y = write([ship.line1, ship.line2].filter(Boolean).join(", "), MARGIN, y, CONTENT_WIDTH);
  y = write(`${ship.city}, ${ship.state} ${ship.pincode}`, MARGIN, y, CONTENT_WIDTH);
  y = write(`Mobile: ${ship.mobile}`, MARGIN, y, CONTENT_WIDTH) + 12;

  // Line table. One state → CGST + SGST; between states → IGST.
  const sum = (key: "taxable" | "cgst" | "sgst" | "igst" | "total") => lines.reduce((n, l) => n + l[key], 0);
  const igst = sum("igst") > 0;
  const taxColumns: Column[] = igst
    ? [{ title: "IGST", width: 104, align: "right", value: (l) => money(l.igst) }]
    : [
        { title: "CGST", width: 52, align: "right", value: (l) => money(l.cgst) },
        { title: "SGST", width: 52, align: "right", value: (l) => money(l.sgst) },
      ];
  const columns: Column[] = [
    { title: "#", width: 18, align: "left", value: (_l, i) => String(i + 1) },
    {
      title: "Item",
      width: 0,
      align: "left",
      value: (l) => `${l.description}${l.isGift ? " - Reward gift" : ""}${l.sku ? `\n${l.sku}` : ""}`,
    },
    { title: "HSN", width: 50, align: "left", value: (l) => l.hsnCode },
    { title: "Qty", width: 26, align: "right", value: (l) => String(l.quantity) },
    { title: "Taxable", width: 62, align: "right", value: (l) => money(l.taxable) },
    { title: "GST", width: 32, align: "right", value: (l) => `${l.gstRate}%` },
    ...taxColumns,
    { title: "Total", width: 64, align: "right", value: (l) => money(l.total) },
  ];
  columns[1]!.width = CONTENT_WIDTH - columns.reduce((n, c) => n + c.width, 0);

  const row = (cells: string[], top: number, bold = false): number => {
    let x = MARGIN;
    let bottom = top;
    columns.forEach((c, i) => {
      if (cells[i]) bottom = Math.max(bottom, write(cells[i]!, x + 2, top, c.width - 4, { size: 8.5, bold, align: c.align }));
      x += c.width;
    });
    return bottom;
  };
  const header = (top: number) => {
    doc.rect(MARGIN, top - 3, CONTENT_WIDTH, 18).fill("#f0f0f0");
    return row(columns.map((c) => c.title), top, true) + 6;
  };

  y = header(y);
  lines.forEach((line, i) => {
    const cells = columns.map((c) => c.value(line, i));
    style(cells[1]!, 8.5);
    const height = doc.heightOfString(cells[1]!, { width: columns[1]!.width - 4 });
    if (y + height > PAGE_BOTTOM - 20) {
      doc.addPage();
      y = header(MARGIN);
    }
    y = row(cells, y) + 3;
    rule(y);
    y += 5;
  });

  // Totals and notes stay together.
  if (y + 150 > PAGE_BOTTOM) {
    doc.addPage();
    y = MARGIN;
  }
  const totalRow = (label: string, value: string, bold = false) => {
    write(label, right, y, half / 2, { bold, size: bold ? 11 : 9 });
    y = write(value, right + half / 2, y, half / 2, { bold, size: bold ? 11 : 9, align: "right" });
  };
  y += 4;
  totalRow("Taxable value", `₹${money(sum("taxable"))}`);
  if (igst) totalRow("IGST", `₹${money(sum("igst"))}`);
  else {
    totalRow("CGST", `₹${money(sum("cgst"))}`);
    totalRow("SGST", `₹${money(sum("sgst"))}`);
  }
  totalRow("Total", `₹${money(sum("total"))}`, true);

  y += 14;
  const notes = [
    "Prices include GST. Coupon discounts are already taken off each item's value.",
    ...(order.rewardPointsUsed > 0 ? [`Reward gifts were redeemed for ${order.rewardPointsUsed} points, at no charge.`] : []),
    "Tax is not payable on reverse charge.",
    ...(seller.footerNote ? [seller.footerNote] : []),
    "This is a computer-generated invoice and needs no signature.",
  ];
  for (const note of notes) y = write(note, MARGIN, y, CONTENT_WIDTH, { size: 8, color: GREY });

  doc.end();
  return done;
}
