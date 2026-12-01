import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const initials = (name?: string) =>
  (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

/** Photo when the person shares it, initials otherwise; decorative because the name is always beside it. */
export function PersonAvatar({ name, src, size = 40, square }: { name?: string; src?: string; size?: 40 | 64; square?: boolean }) {
  return (
    <Avatar aria-hidden className={cn(size === 64 ? "size-16 text-lg" : "size-10", square && "rounded-control after:rounded-control")}>
      {src ? <AvatarImage src={src} alt="" /> : null}
      <AvatarFallback className={cn("bg-muted font-medium text-foreground", square && "rounded-control")}>
        {initials(name) || "R"}
      </AvatarFallback>
    </Avatar>
  );
}
