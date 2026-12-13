import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "PCdailydeals — compare PC component & laptop prices in India",
    template: "%s · PCdailydeals",
  },
  description:
    "Compare prices for graphics cards, processors, RAM, SSDs, laptops and software across Indian shops. Price history, price drop alerts and daily deals.",
  applicationName: "PCdailydeals",
  openGraph: { siteName: "PCdailydeals", locale: "en_IN", type: "website" },
  twitter: { card: "summary_large_image" },
  formatDetection: { telephone: false },
  // Site ownership check for the Cuelinks affiliate network.
  other: { "cuelinks-verification": "VERIFY-CL-45CQ45FH" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0b16" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
