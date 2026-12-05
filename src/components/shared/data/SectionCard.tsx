import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A bordered section for one real object or home section. Never nest one inside another. */
export function SectionCard({
  title,
  action,
  children,
  className,
  headingLevel = 2,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <section className={cn("rounded-card border bg-card shadow-card", className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <Heading className="text-base font-semibold text-primary">{title}</Heading>
        {action}
      </div>
      <div className="p-4 pt-3">{children}</div>
    </section>
  );
}
