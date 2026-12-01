// Lists every route that still renders the "isn't available yet" state (PendingScreen).
// `node scripts/check-pending.mjs` reports; `--strict` exits 1 if any remain (used by `npm run release:check`).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(process.cwd(), "src/app");
const strict = process.argv.includes("--strict");

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : name === "page.tsx" ? [path] : [];
  });
}

const pending = walk(root)
  .filter((file) => /<PendingScreen\b/.test(readFileSync(file, "utf8")))
  .map((file) => {
    const route =
      "/" +
      relative(root, file)
        .replace(/\/page\.tsx$/, "")
        .split("/")
        .filter((s) => !/^\(.*\)$/.test(s))
        .join("/");
    const section = readFileSync(file, "utf8").match(/<PendingScreen[^>]*section="([^"]+)"/)?.[1] ?? "?";
    return { route, section };
  })
  .sort((a, b) => a.route.localeCompare(b.route));

if (pending.length === 0) {
  console.log("No pending sections: every route renders a finished screen.");
} else {
  console.log(`${pending.length} route(s) still show "isn't available yet":`);
  for (const p of pending) console.log(`  ${p.route}  (section: ${p.section})`);
}
if (strict && pending.length > 0) {
  console.error("\nRelease check failed: finish these screens before the audit build.");
  process.exit(1);
}
