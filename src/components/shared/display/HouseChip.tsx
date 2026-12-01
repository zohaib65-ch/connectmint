import Link from "next/link";
import { HouseIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatHouse } from "@/lib/format/house";
import { cn } from "@/lib/utils";

export type HouseChipProps = { number: string | number; href?: string; className?: string };

/** House numbers always render as "House 214". */
export function HouseChip({ number, href, className }: HouseChipProps) {
  const classes = cn(
    "h-6 gap-1 rounded-control border-border bg-card px-2 text-[13px] font-medium text-foreground tabular",
    href && "hover:bg-muted",
    className,
  );
  const content = (
    <>
      <HouseIcon aria-hidden className="size-3.5 text-muted-foreground" />
      {formatHouse(number)}
    </>
  );
  return href ? (
    <Badge variant="outline" className={classes} render={<Link href={href} />}>
      {content}
    </Badge>
  ) : (
    <Badge variant="outline" className={classes}>
      {content}
    </Badge>
  );
}
