import type { Metadata } from "next";
import { Instrument_Sans } from "next/font/google";
import type { ReactNode } from "react";
import { copy } from "../lib/copy";
import "./globals.css";

export const metadata: Metadata = { title: copy.brand };

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  weight: "variable",
  axes: ["wdth"],
  variable: "--font-instrument-sans",
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={instrumentSans.variable}>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
