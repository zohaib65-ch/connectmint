// The wall's fixed reaction set (decision WALL-5). Emoji are stored as code points so source files stay free of
// emoji literals (scripts/check-copy.mjs). The API accepts only these keys.

import type { WallReaction } from "@/lib/api/domains/wall/types";

export const REACTIONS: { key: WallReaction; label: string; emoji: string }[] = [
  { key: "thumbs_up", label: "Thumbs up", emoji: String.fromCodePoint(0x1f44d) },
  { key: "heart", label: "Heart", emoji: String.fromCodePoint(0x2764, 0xfe0f) },
  { key: "laugh", label: "Laugh", emoji: String.fromCodePoint(0x1f602) },
  { key: "wow", label: "Wow", emoji: String.fromCodePoint(0x1f62e) },
  { key: "sad", label: "Sad", emoji: String.fromCodePoint(0x1f622) },
  { key: "thanks", label: "Thanks", emoji: String.fromCodePoint(0x1f64f) },
];

export const reactionByKey = Object.fromEntries(REACTIONS.map((r) => [r.key, r])) as Record<WallReaction, (typeof REACTIONS)[number]>;
