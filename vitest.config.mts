import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// jsdom (dev-only, client-approved) so component tests can render each screen state.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next bundles server-only; tests use its empty stub.
      "server-only": fileURLToPath(new URL("./node_modules/next/dist/compiled/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    include: ["src/**/*.test.{ts,tsx}", "tests/unit/**/*.test.{ts,tsx}"],
    env: { NEXT_PUBLIC_API_MODE: "mock" },
  },
});
