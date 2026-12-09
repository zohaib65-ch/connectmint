import { TentTreeIcon } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type CampLogoTileProps = {
  camp: { name: string; initials: string; logoUrl?: string | null };
  size?: "sm" | "md" | "lg";
  className?: string;
};

const sizes = { sm: "size-8 text-sm", md: "size-10 text-base", lg: "size-12 text-lg" } as const;

/**
 * The camp's logo on a white rounded tile (client design). Used in the Home header band, the sidebar camp
 * switcher and the communities list. Without a logo, a camp icon shows on a brand gradient (no initials).
 */
export function CampLogoTile({ camp, size = "md", className }: CampLogoTileProps) {
  return (
    <Avatar className={cn("rounded-tile border border-border bg-card after:rounded-tile", sizes[size], className)}>
      {camp.logoUrl ? <AvatarImage src={camp.logoUrl} alt="" className="rounded-tile object-contain p-1" /> : null}
      <AvatarFallback aria-label={camp.name} className="rounded-tile bg-linear-to-br from-primary to-primary/70 text-primary-foreground">
        <TentTreeIcon aria-hidden className="size-[55%]" />
      </AvatarFallback>
    </Avatar>
  );
}
