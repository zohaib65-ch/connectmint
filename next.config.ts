import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // E2E builds into its own folder so it never overwrites a running dev server's .next.
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  cacheComponents: true,
  experimental: {
    // Mock mode hands uploaded files (up to 15 MB) to the in-process mock through a Server Action. Real mode uploads
    // straight to the backend's storage, so the default 1 MB limit stays.
    serverActions: { bodySizeLimit: process.env.NEXT_PUBLIC_API_MODE === "real" ? "1mb" : "16mb" },
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
