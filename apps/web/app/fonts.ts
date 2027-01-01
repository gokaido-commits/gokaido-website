import { Geist, Montserrat, Roboto } from "next/font/google";
import localFont from "next/font/local";

export const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
  variable: "--font-montserrat",
  display: "swap",
});

export const roboto = Roboto({
  subsets: ["latin"],
  // 300/900 are for blog posts, where the admin editor offers Light → Black.
  weight: ["300", "400", "500", "700", "900"],
  variable: "--font-roboto",
  display: "swap",
});

export const geist = Geist({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-geist",
  display: "swap",
  // Used in a few small places; not worth a preload on every page.
  preload: false,
});

// Google keeps ₹ in the latin-ext files, so one price on a page used to pull in
// 92 KB of accented letters. These hold just that glyph (all weights, cut from
// the same fonts, OFL) and sit first in the font stacks in globals.css.
export const rupeeMontserrat = localFont({
  src: "./fonts/rupee-montserrat.woff2",
  weight: "100 900",
  variable: "--font-rupee-montserrat",
  display: "swap",
  declarations: [{ prop: "unicode-range", value: "U+20B9" }],
  adjustFontFallback: false,
  preload: false,
});

export const rupeeRoboto = localFont({
  src: "./fonts/rupee-roboto.woff2",
  weight: "100 900",
  variable: "--font-rupee-roboto",
  display: "swap",
  declarations: [{ prop: "unicode-range", value: "U+20B9" }],
  adjustFontFallback: false,
  preload: false,
});
