import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import { TransactionTray } from "@/components/TransactionTray";
import { PendingTxResolver } from "@/lib/wallet/PendingTxResolver";
import { LazyCommandPalette } from "@/components/LazyCommandPalette";

export const metadata: Metadata = {
  title: {
    default: "Refract — Parametric insurance on Stellar",
    template: "%s · Refract",
  },
  description:
    "Trustless, oracle-triggered parametric insurance. No claims form — automatic payout within seconds of a qualifying event.",
  metadataBase: new URL("https://refract.example"),
  icons: {
    icon: "/favicon.svg",
  },
  openGraph: {
    title: "Refract Protocol",
    description: "Oracle-triggered parametric insurance on Stellar/Soroban.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#07050f",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          href="/fonts/inter-var.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/jetbrains-mono-var.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body className="font-body">
        <a href="#main-content" className="pm-skip-link">
          Skip to main content
        </a>
        <Providers>
          <PendingTxResolver />
          <RealtimeBootstrap />
          {children}
          <TransactionTray />
          <LazyCommandPalette />
        </Providers>
      </body>
    </html>
  );
}
