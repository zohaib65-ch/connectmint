import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";

/** Photo when the person shares it, initials otherwise; decorative because the name is always beside it. */
export function PersonAvatar({ name, src, size = 40, square }: { name?: string; src?: string; size?: 40 | 64; square?: boolean }) {
  return <InitialsAvatar name={name} src={src} size={size} shape={square ? "square" : "circle"} />;
}
