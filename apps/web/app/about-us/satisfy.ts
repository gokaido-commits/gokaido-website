import { Satisfy } from "next/font/google";

// In its own file: every font in a module imported by the layout is preloaded on every page.

/** Handwritten script for the founder's thank-you letter on /about-us (designer's pick). */
export const satisfy = Satisfy({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-satisfy",
  display: "swap",
});
