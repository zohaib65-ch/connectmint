import { createElement } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { CommitteeIconValue } from "@/lib/api/domains/committees/types";
import { cn } from "@/lib/utils";
import { iconFor } from "../copy";

/** The committee's curated Lucide icon or uploaded logo, in an Avatar. */
export function CommitteeIcon({ icon, size = "md", className }: { icon: CommitteeIconValue; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "lg" ? "size-14" : size === "sm" ? "size-8" : "size-10";
  return (
    <Avatar className={cn(box, className)}>
      {icon.kind === "logo" ? <AvatarImage src={icon.url} alt="" /> : null}
      <AvatarFallback className="bg-secondary text-secondary-foreground">
        {icon.kind === "icon" ? createElement(iconFor(icon.key), { "aria-hidden": true, className: size === "lg" ? "size-6" : "size-5" }) : null}
      </AvatarFallback>
    </Avatar>
  );
}
