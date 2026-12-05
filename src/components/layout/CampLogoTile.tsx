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
 * switcher and the communities list. Without a logo, the initials show in the brand colour.
 */
export function CampLogoTile({ camp, size = "md", className }: CampLogoTileProps) {
  return (
    <Avatar className={cn("rounded-tile border border-border bg-card after:rounded-tile", sizes[size], className)}>
      {camp.logoUrl ? <AvatarImage src={camp.logoUrl} alt="" className="rounded-tile object-contain p-1" /> : null}
      <AvatarFallback className="rounded-tile bg-card font-heading font-bold text-primary">{camp.initials}</AvatarFallback>
    </Avatar>
  );
}
