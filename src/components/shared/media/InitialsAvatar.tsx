import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { UserRoundIcon, UsersRoundIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Up to two initials from a name ("Book club" → "BC"). */
export function nameInitials(name?: string) {
  return (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

const TONES = [
  "bg-gradient-to-br from-accent to-secondary text-primary",
  "bg-gradient-to-br from-highlight-soft to-highlight text-foreground",
  "bg-gradient-to-br from-success-soft to-success/40 text-success",
  "bg-gradient-to-br from-info-soft to-info/40 text-info",
] as const;

/** Same name always gets the same tone. */
function toneFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/**
 * Placeholder avatar: the photo when there is one, otherwise a person silhouette (or a group icon on a tone).
 * Decorative; the name is always shown beside it.
 */
export function InitialsAvatar({
  name,
  src,
  size = 40,
  shape = "circle",
  kind = "person",
  className,
}: {
  kind?: "person" | "group";
  name?: string;
  src?: string;
  size?: number;
  shape?: "circle" | "square";
  className?: string;
}) {
  const square = shape === "square";
  const Icon = kind === "group" ? UsersRoundIcon : UserRoundIcon;
  const iconSize = Math.round(size * 0.5);
  return (
    <Avatar
      aria-hidden
      className={cn("shrink-0", square && "rounded-card after:rounded-card", className)}
      style={{ width: size, height: size }}
    >
      {src ? <AvatarImage src={src} alt="" className={cn(square && "rounded-card")} /> : null}
      <AvatarFallback className={cn(kind === "group" ? toneFor(name ?? "") : "bg-muted text-muted-foreground", square && "rounded-card")}>
        <Icon aria-hidden style={{ width: iconSize, height: iconSize }} strokeWidth={1.75} />
      </AvatarFallback>
    </Avatar>
  );
}

/** Silhouette for an AvatarFallback when a person has no photo. */
export function PersonPlaceholder({ className }: { className?: string }) {
  return <UserRoundIcon aria-hidden strokeWidth={1.75} className={cn("size-[55%] text-muted-foreground", className)} />;
}
