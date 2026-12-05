import { BRAND } from "@/lib/brand-colors";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ConnectMint",
    short_name: "ConnectMint",
    description: "Your camp's notices, calendar, bus duty, committees and neighbours in one place.",
    start_url: "/",
    display: "standalone",
    background_color: BRAND.lavender,
    theme_color: BRAND.royal,
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
