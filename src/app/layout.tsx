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
  title: { default: "ConnectMint", template: "%s | ConnectMint" },
  description: "Your camp's notices, calendar, bus duty, committees and neighbours in one place.",
  applicationName: "ConnectMint",
};

export const viewport: Viewport = {
  themeColor: "#542B83",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={cn("h-full antialiased", display.variable, text.variable)}>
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
