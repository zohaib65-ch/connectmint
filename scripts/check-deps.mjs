#!/usr/bin/env node
// Fails when package.json lists a runtime dependency that is not allowed by docs/tech-rules.md
// ("Allowed non-UI libraries" + shadcn-supplied packages) or recorded in docs/decisions.md.
// Add a package here only together with its decisions.md entry.
import { readFileSync } from "node:fs";

const allowed = new Map([
  ["next", "stack"],
  ["react", "stack"],
  ["react-dom", "stack"],
  // shadcn CLI and the packages it installed for our components
  ["shadcn", "shadcn"],
  ["@shadcn/react", "shadcn"],
  ["@base-ui/react", "shadcn"],
  ["class-variance-authority", "shadcn"],
  ["cn", "shadcn"],
  ["cmdk", "shadcn command"],
  ["input-otp", "shadcn input-otp"],
  ["react-day-picker", "shadcn calendar"],
  ["date-fns", "shadcn calendar"],
  ["chart.js", "charts (D-072)"],
  ["react-chartjs-2", "charts (D-072)"],
  ["tw-animate-css", "shadcn"],
  ["lucide-react", "icons"],
  ["react-hook-form", "forms"],
  ["zod", "forms"],
  ["@hookform/resolvers", "forms"],
]);
// Dev dependencies are allowlisted too (package policy: ask before adding anything).
const allowedDev = new Set([
  "typescript",
  "tailwindcss",
  "@tailwindcss/turbopack",
  "@tailwindcss/postcss",
  "eslint",
  "eslint-config-next",
  "prettier",
  "vitest",
  "@testing-library/react",
  "@playwright/test",
  "@axe-core/playwright",
  "@types/node",
  "@types/react",
  "@types/react-dom",
  // dev-only, approved by the client 2026-11-28 for component tests
  "jsdom",
]);

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const problems = [];

for (const name of Object.keys(pkg.dependencies ?? {})) {
  if (!allowed.has(name)) problems.push(`${name}: not in the allowlist. Add a decisions.md entry and list it in scripts/check-deps.mjs.`);
}
for (const name of Object.keys(pkg.devDependencies ?? {})) {
  if (!allowedDev.has(name)) problems.push(`${name}: dev dependency not allowed by the package policy.`);
}

if (problems.length) {
  console.error("Dependency check failed:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`Dependency check passed (${Object.keys(pkg.dependencies ?? {}).length} runtime dependencies allowed).`);
