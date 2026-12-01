#!/usr/bin/env node
// Fails when source under src/ contains emoji, lorem ipsum or placeholder names (docs/design-system.md "Never do").
// Emoji picker data comes from emojibase-data at runtime and is not scanned.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = new URL("../src", import.meta.url).pathname;
const emoji = /\p{Extended_Pictographic}/u;
const banned = [/lorem ipsum/i, /\bjohn doe\b/i, /\bjane doe\b/i, /something went wrong/i];

const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else if (/\.(tsx?|css|md|json)$/.test(entry)) files.push(path);
  }
})(root);

const problems = [];
for (const file of files) {
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, i) => {
      const where = `${relative(process.cwd(), file)}:${i + 1}`;
      if (emoji.test(line)) problems.push(`${where} contains an emoji`);
      for (const re of banned) if (re.test(line)) problems.push(`${where} matches banned copy ${re}`);
    });
}

if (problems.length) {
  console.error("Copy check failed:\n" + problems.map((p) => `  - ${p}`).join("\n"));
  process.exit(1);
}
console.log(`Copy check passed (${files.length} files).`);
