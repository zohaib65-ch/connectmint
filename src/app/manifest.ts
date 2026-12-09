import { BRAND } from "@/lib/brand-colors";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CollabMint",
    short_name: "CollabMint",
    description: "Your camp's notices, calendar, bus duty, committees and neighbours in one place.",
    start_url: "/",
    display: "standalone",
    background_color: BRAND.lavender,
    theme_color: BRAND.royal,
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
