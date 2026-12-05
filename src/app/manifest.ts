import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ConnectMint",
    short_name: "ConnectMint",
    description: "Your camp's notices, calendar, bus duty, committees and neighbours in one place.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F8F7",
    theme_color: "#542B83",
    icons: [{ src: "/favicon.ico", sizes: "48x48", type: "image/x-icon" }],
  };
}
