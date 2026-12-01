// Common emoji for the composer picker and quick reactions.
// Stored as code points so source files stay free of emoji literals (scripts/check-copy.mjs).

const codePoints: number[][] = [
  [0x1f44d],
  [0x2764, 0xfe0f],
  [0x1f602],
  [0x1f60a],
  [0x1f389],
  [0x1f64f],
  [0x1f44f],
  [0x1f525],
  [0x1f60d],
  [0x1f622],
  [0x1f62e],
  [0x1f914],
  [0x1f44b],
  [0x1f4aa],
  [0x2705, 0xfe0f],
  [0x1f31f],
  [0x1f600],
  [0x1f642],
  [0x1f609],
  [0x1f60e],
  [0x1f973],
  [0x1f917],
  [0x1f605],
  [0x1f62c],
  [0x1f634],
  [0x1f631],
  [0x1f621],
  [0x1f44c],
  [0x270c, 0xfe0f],
  [0x1f91d],
  [0x1f64c],
  [0x1f440],
  [0x1f4af],
  [0x1f308],
  [0x2600, 0xfe0f],
  [0x1f334],
  [0x1f3d6],
  [0x1f68c],
  [0x26bd, 0xfe0f],
  [0x1f355],
];

export const EMOJI: string[] = codePoints.map((cp) => String.fromCodePoint(...cp));

/** The first six are offered as quick reactions. */
export const QUICK_REACTIONS: string[] = EMOJI.slice(0, 6);
