import { MegaphoneIcon, OctagonAlertIcon, NewspaperIcon, TriangleAlertIcon, type LucideIcon } from "lucide-react";
import type { NoticeKind } from "@/lib/api/types";

/** Notice treatments (rule 4, docs/design-system.md § Surfaces). */
export const noticeStyle: Record<NoticeKind, { icon: LucideIcon; label: string | null; surface: string; iconClass: string }> = {
  emergency: {
    icon: OctagonAlertIcon,
    label: "Emergency",
    surface: "border-l-[3px] border-l-destructive bg-destructive-soft",
    iconClass: "text-destructive",
  },
  urgent: {
    icon: TriangleAlertIcon,
    label: "Urgent",
    surface: "border-l-[3px] border-l-attention bg-attention-soft/70",
    iconClass: "text-attention-foreground",
  },
  official: { icon: MegaphoneIcon, label: "Official", surface: "border-l-[3px] border-l-info bg-card", iconClass: "text-info" },
  standard: { icon: NewspaperIcon, label: null, surface: "bg-card", iconClass: "text-muted-foreground" },
};
