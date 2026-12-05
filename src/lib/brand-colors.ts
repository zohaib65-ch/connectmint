// Literal copies of the brand CSS variables in src/app/globals.css, for the few places that cannot read CSS:
// the web manifest, the viewport theme colour, contrast maths on a camp's chosen colour, and SVGs built as
// strings (mock images). Keep these in step with globals.css. Everything rendered in JSX uses theme tokens.

export const BRAND = {
  royal: "#542B83",
  royalDeep: "#3F1F66",
  violet: "#6B3FA0",
  ink: "#2A1546",
  inkMuted: "#655478",
  lavender: "#F2ECF9",
  lavenderStrong: "#E7DCF3",
  lavenderMid: "#DCCDEE",
  lavenderLine: "#D9CDE8",
  lavenderBorder: "#B9A5D6",
  /** Demo map fills (public/mock/maps/alder.svg): hall, park and pool. Ink text passes 4.5:1 on each. */
  mapHall: "#D9C8EE",
  mapPark: "#C9B3E6",
  mapPool: "#DCE4F7",
  gold: "#D4AF37",
  goldSoft: "#F9EFCF",
  harbor: "#1B5A9E",
  amber: "#8F4500",
  brick: "#B42318",
  white: "#FFFFFF",
} as const;

/** Preset swatches offered when a camp picks its brand colour (all pass 4.5:1 with white text). */
export const BRAND_PRESETS = [BRAND.royal, BRAND.royalDeep, BRAND.violet, BRAND.harbor, BRAND.amber, BRAND.brick, BRAND.ink];

/** Mock photo placeholder fills: purple family only. */
export const MOCK_PHOTO_FILLS = [BRAND.royal, BRAND.violet, BRAND.royalDeep, BRAND.harbor, BRAND.ink, BRAND.inkMuted];
