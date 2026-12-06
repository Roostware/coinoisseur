import type { Metadata, Viewport } from "next";
import { Geist_Mono, IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

// next/font downloads and self-hosts these at build time, so the strict CSP
// (no third-party fonts) is respected.
const plex = IBM_Plex_Sans({
  variable: "--font-plex",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Coinoisseur: snap receipts, follow your budget",
  description:
    "Take a photo of a receipt and Coinoisseur reads it, sorts it into a category and tracks it against your monthly budgets.",
  openGraph: {
    type: "website",
    siteName: "Coinoisseur",
    title: "Coinoisseur: stop typing in receipts",
    description:
      "Take a photo of a receipt and Coinoisseur reads it, sorts it into a category and tracks it against your monthly budgets.",
  },
  twitter: {
    card: "summary",
    title: "Coinoisseur: stop typing in receipts",
    description:
      "Take a photo of a receipt and Coinoisseur reads it, sorts it into a category and tracks it against your monthly budgets.",
  },
};

export const viewport: Viewport = {
  themeColor: "#1d2027",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${plex.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
