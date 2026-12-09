import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { CampPreview } from "@/lib/api/domains/onboarding/types";

export function CampAvatar({ camp, size = "md" }: { camp: CampPreview; size?: "md" | "sm" }) {
  return (
    <Avatar className={`${size === "md" ? "size-12" : "size-10"} rounded-control after:rounded-control`}>
      {camp.logoUrl ? <AvatarImage src={camp.logoUrl} alt="" /> : null}
      <AvatarFallback
        className="rounded-control font-heading font-semibold text-primary-foreground"
        style={{ background: camp.brandColor }}
      >
        {camp.initials}
      </AvatarFallback>
    </Avatar>
  );
}
