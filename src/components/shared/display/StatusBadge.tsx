import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { statusCatalog, type StatusKey, type StatusTone } from "./status";

const toneClass: Record<StatusTone, string> = {
  neutral: "bg-muted text-foreground",
  info: "bg-info-soft text-info",
  attention: "bg-attention-soft text-foreground",
  success: "bg-highlight-soft text-[var(--spruce)]",
  danger: "bg-destructive-soft text-destructive",
};

const dotClass: Record<StatusTone, string> = {
  neutral: "bg-muted-foreground",
  info: "bg-info",
  attention: "bg-attention",
  success: "bg-[var(--spruce)]",
  danger: "bg-destructive",
};

export type StatusBadgeProps = {
  status: StatusKey;
  /** Override the catalogue label when a screen needs more specific copy. */
  label?: string;
  size?: "sm" | "md";
  className?: string;
};

export function StatusBadge({ status, label, size = "md", className }: StatusBadgeProps) {
  const entry = statusCatalog[status];
  return (
    <Badge
      variant="secondary"
      data-status={status}
      data-tone={entry.tone}
      className={cn(
        "gap-1.5 rounded-control border-0 font-medium",
        size === "sm" ? "h-5 px-1.5 text-xs" : "h-6 px-2 text-[13px]",
        toneClass[entry.tone],
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", dotClass[entry.tone])} />
      {label ?? entry.label}
    </Badge>
  );
}
