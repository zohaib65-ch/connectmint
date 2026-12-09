import { BRAND } from "@/lib/brand-colors";
import type { Metadata, Viewport } from "next";
import { Red_Hat_Display, Red_Hat_Text } from "next/font/google";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ServiceWorkerRegistration } from "@/lib/offline/ServiceWorkerRegistration";
import { cn } from "@/lib/utils";
import "./globals.css";

const display = Red_Hat_Display({ subsets: ["latin"], variable: "--font-display", display: "swap" });
const text = Red_Hat_Text({ subsets: ["latin"], variable: "--font-text", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CollabMint", template: "%s – CollabMint" },
  description: "Your camp's notices, calendar, bus duty, committees and neighbours in one place.",
  applicationName: "CollabMint",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  openGraph: { siteName: "CollabMint", images: [{ url: "/brand/og.png", width: 1200, height: 630, alt: "CollabMint by Ellamintal" }] },
};

export const viewport: Viewport = {
  themeColor: BRAND.royal,
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: browser extensions (e.g. page rulers) add inline styles to <html> before React
    // loads. It only ignores attribute differences on this element, not its children.
    <html lang="en" className={cn("h-full antialiased", display.variable, text.variable)} suppressHydrationWarning>
      <body className="flex min-h-full flex-col">
        <TooltipProvider>
          {children}
          <Toaster />
          <ServiceWorkerRegistration />
        </TooltipProvider>
      </body>
    </html>
  );
}
