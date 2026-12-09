import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Centred single-column card with the CollabMint lockup, title and body slot (docs/screens.md § Auth). */
export function AuthCard({
  title,
  description,
  children,
  wide = false,
  className,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** 440px instead of 400px (AUTH-04, AUTH-05). */
  wide?: boolean;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="auth-title"
      className={cn(
        "w-full space-y-6 rounded-card border bg-card p-4 md:p-6 shadow-card",
        wide ? "lg:max-w-[440px]" : "lg:max-w-[400px]",
        className,
      )}
    >
      <div className="space-y-1">
        <h1 id="auth-title" className="text-2xl lg:text-[28px]">
          {title}
        </h1>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
