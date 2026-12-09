/**
 * Fallback placeholder for text fields that do not pass their own. Built from the visible label so every field shows
 * a hint without a hand-written string at each call site. Never invents phone numbers or other personal data.
 */
export function placeholderFor(label: string, opts: { type?: string; inputMode?: string; textarea?: boolean } = {}): string {
  const base = label.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const low = base.toLowerCase();
  if (opts.type === "email" || /\bemail addresses\b/.test(low)) return low.includes("addresses") ? "name@example.com, another@example.com" : "name@example.com";
  if (/\bemail\b/.test(low)) return "name@example.com";
  if (opts.type === "tel" || /\bphone\b/.test(low)) return "Phone number";
  if (opts.type === "url" || /\bwebsite\b/.test(low)) return "https://";
  if (opts.type === "password" || /\bpassword\b/.test(low)) return /^confirm\b/.test(low) ? "Re-enter the new password" : /^new\b/.test(low) ? "Enter a new password" : "Enter your password";
  if (opts.inputMode === "numeric" || opts.inputMode === "decimal") return "0";
  if (base.endsWith("?")) return "Type your answer";
  if (!base) return opts.textarea ? "Type here" : "Enter a value";
  const lc = /^[A-Z0-9]{2}/.test(base) || /^\d/.test(base) ? base : base.charAt(0).toLowerCase() + base.slice(1);
  return `Enter ${lc}`;
}
