// Runtime helpers the mock adapters (and demo-data records) use: stable hashes, money conversion and
// illustrated placeholder images. Demo-data files hold records only; anything computed lives here.

import QRCode from "qrcode";
import { BRAND, MOCK_PHOTO_FILLS } from "@/lib/brand-colors";
import { minorDigits } from "@/lib/format/money";
import type { Priority, Urgency } from "@/lib/api/domains/maintenance/types";

/** Simple non-cryptographic hash for stable mock tokens. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export const tokenFor = (regId: string) =>
  `TKT-${hash(regId).toString(36).toUpperCase().padStart(7, "0")}${hash(`${regId}x`).toString(36).toUpperCase().slice(0, 4)}`;

/** Converts minor units with a decimal-string rate (1 unit of `from` = rate units of `to`), rounding half up. */
export function convertMinor(amountMinor: number, from: string, to: string, rate: string): number {
  if (from === to) return amountMinor;
  const [whole = "0", frac = ""] = rate.split(".");
  const num = BigInt(`${whole}${frac}`);
  const scale = BigInt(10) ** BigInt(frac.length);
  const shift = minorDigits(to) - minorDigits(from);
  let n = BigInt(amountMinor) * num;
  let d = scale;
  if (shift >= 0) n *= BigInt(10) ** BigInt(shift);
  else d *= BigInt(10) ** BigInt(-shift);
  const neg = n < BigInt(0);
  const abs = neg ? -n : n;
  const q = (abs * BigInt(2) + d) / (d * BigInt(2));
  return Number(neg ? -q : q);
}

/** A neutral illustrated placeholder for a photo (mock mode has no image storage). */
export function photoPlaceholder(label: string, seed = 0): string {
  const color = MOCK_PHOTO_FILLS[seed % MOCK_PHOTO_FILLS.length];
  const safe = label.replace(/[<>&"']/g, "").slice(0, 28);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><rect width="640" height="480" fill="${color}"/><circle cx="470" cy="150" r="60" fill="${BRAND.white}" opacity="0.25"/><path d="M0 400 L200 230 L340 360 L440 280 L640 430 L640 480 L0 480 Z" fill="${BRAND.white}" opacity="0.2"/><text x="40" y="80" font-family="sans-serif" font-size="34" fill="${BRAND.white}">${safe}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function defaultPriority(urgency: Urgency): Priority {
  return urgency === "emergency" ? "P1" : urgency === "high" ? "P2" : urgency === "normal" ? "P3" : "P4";
}

/** A simple illustrated "photo" so the mock needs no binary files. */
export function svgPhoto(label: string, sky: string, ground: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="${sky}"/><circle cx="640" cy="140" r="60" fill="${BRAND.gold}"/><path d="M0 420 Q200 340 400 410 T800 400 V600 H0Z" fill="${ground}"/><text x="40" y="560" font-family="sans-serif" font-size="32" fill="${BRAND.ink}">${label}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** A real, scannable QR code for a token or URL (qrcode package), as a crisp SVG. */
export function qrSvg(token: string): string {
  const { modules } = QRCode.create(token, { errorCorrectionLevel: "M" });
  const n = modules.size;
  const cells: string[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (modules.get(y, x)) cells.push(`M${x} ${y}h1v1h-1z`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${n + 8} ${n + 8}" shape-rendering="crispEdges"><rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="#fff"/><path fill="#000" d="${cells.join("")}"/></svg>`;
}

export const qrDataUrl = (token: string) => `data:image/svg+xml;base64,${Buffer.from(qrSvg(token)).toString("base64")}`;
