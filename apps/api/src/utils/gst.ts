// GST arithmetic for invoices. Website prices include GST, so tax is worked
// back out of what was paid.

const round2 = (n: number) => Math.round(n * 100) / 100;

// GST state code → names people type for it. The first one is printed.
const STATES: Record<string, string[]> = {
  "01": ["Jammu and Kashmir", "jammu kashmir", "j&k", "jammu", "kashmir"],
  "02": ["Himachal Pradesh", "hp"],
  "03": ["Punjab", "pb"],
  "04": ["Chandigarh", "ch"],
  "05": ["Uttarakhand", "uttaranchal", "uk"],
  "06": ["Haryana", "hr"],
  "07": ["Delhi", "new delhi", "nct of delhi", "dl"],
  "08": ["Rajasthan", "rj"],
  "09": ["Uttar Pradesh", "up"],
  "10": ["Bihar", "br"],
  "11": ["Sikkim", "sk"],
  "12": ["Arunachal Pradesh", "ar"],
  "13": ["Nagaland", "nl"],
  "14": ["Manipur", "mn"],
  "15": ["Mizoram", "mz"],
  "16": ["Tripura", "tr"],
  "17": ["Meghalaya", "ml"],
  "18": ["Assam", "as"],
  "19": ["West Bengal", "wb"],
  "20": ["Jharkhand", "jh"],
  "21": ["Odisha", "orissa", "od"],
  "22": ["Chhattisgarh", "chattisgarh", "cg"],
  "23": ["Madhya Pradesh", "mp"],
  "24": ["Gujarat", "gj"],
  "26": ["Dadra and Nagar Haveli and Daman and Diu", "daman and diu", "dadra and nagar haveli", "daman", "diu"],
  "27": ["Maharashtra", "maharastra", "mh", "महाराष्ट्र"],
  "29": ["Karnataka", "ka"],
  "30": ["Goa", "ga"],
  "31": ["Lakshadweep", "ld"],
  "32": ["Kerala", "kl"],
  "33": ["Tamil Nadu", "tamilnadu", "tn", "தமிழ்நாடு"],
  "34": ["Puducherry", "pondicherry", "py"],
  "35": ["Andaman and Nicobar Islands", "andaman and nicobar", "andaman", "an"],
  "36": ["Telangana", "ts", "tg"],
  "37": ["Andhra Pradesh", "ap"],
  "38": ["Ladakh", "la"],
};

// Pincode prefixes that sit in one state, longest match first. Prefixes shared
// by several states (e.g. 24x: UP/Uttarakhand) are left out on purpose.
const PINCODE_STATE: [RegExp, string][] = [
  [/^403/, "30"],
  [/^4[0-4]/, "27"],
  [/^737/, "11"],
  [/^744/, "35"],
  [/^11/, "07"],
  [/^1[23]/, "06"],
  [/^17/, "02"],
  [/^194/, "38"],
  [/^1[89]/, "01"],
  [/^3[0-4]/, "08"],
  [/^3[678]/, "24"],
  [/^4[5-8]/, "23"],
  [/^49/, "22"],
  [/^50/, "36"],
  [/^5[1-3]/, "37"],
  [/^5[6-9]/, "29"],
  [/^6(?!05)[0-4]/, "33"],
  [/^6[789]/, "32"],
  [/^7[0-4]/, "19"],
  [/^7[5-7]/, "21"],
  [/^78/, "18"],
];

const normalise = (s: string) =>
  s.toLowerCase().replace(/&/g, " and ").replace(/[.\-_,]/g, " ").replace(/\s+/g, " ").trim();

const STATE_BY_NAME = new Map(
  Object.entries(STATES).flatMap(([code, names]) => names.map((name) => [normalise(name), code] as const))
);

/** State code for an address. Checkout's state box is free text, so a name we don't know falls back to the pincode. */
export function stateCodeOf(address: { state: string; pincode: string }): string | null {
  return (
    STATE_BY_NAME.get(normalise(address.state)) ??
    PINCODE_STATE.find(([pattern]) => pattern.test(address.pincode))?.[1] ??
    null
  );
}

export function placeOfSupply(address: { state: string; pincode: string }): string {
  const code = stateCodeOf(address);
  return code ? `${STATES[code]![0]} (${code})` : address.state;
}

export function isIntraState(sellerGstin: string, address: { state: string; pincode: string }): boolean {
  return stateCodeOf(address) === sellerGstin.slice(0, 2);
}

/** Splits a GST-inclusive amount. The parts always add back up to `total`. */
export function splitTax(total: number, gstRate: number, intraState: boolean) {
  const taxable = round2(total / (1 + gstRate / 100));
  const tax = round2(total - taxable);
  const cgst = intraState ? round2(tax / 2) : 0;
  return { taxable, cgst, sgst: intraState ? round2(tax - cgst) : 0, igst: intraState ? 0 : tax };
}

/** Shares an order-level discount over its lines by value. The last line takes the rounding, so the sum is exact. */
export function spreadDiscount(lineTotals: number[], discount: number): number[] {
  const sum = lineTotals.reduce((a, b) => a + b, 0);
  if (discount <= 0 || sum <= 0) return lineTotals;
  const lastPaid = lineTotals.reduce((last, t, i) => (t > 0 ? i : last), 0);
  let left = round2(discount);
  return lineTotals.map((total, i) => {
    const share = i === lastPaid ? left : Math.min(round2((discount * total) / sum), left);
    left = round2(left - share);
    return round2(total - share);
  });
}

/** "26-27" for any date from 1 Apr 2026 to 31 Mar 2027, India time. */
export function financialYear(date: Date): string {
  const ist = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const start = ist.getUTCMonth() >= 3 ? ist.getUTCFullYear() : ist.getUTCFullYear() - 1;
  return `${String(start % 100).padStart(2, "0")}-${String((start + 1) % 100).padStart(2, "0")}`;
}
