import { cn } from "@/lib/utils";

/** ConnectMint mark and wordmark. The same mark is the favicon (src/app/icon.svg). */
export function BrandLogo({ className, markOnly = false }: { className?: string; markOnly?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <svg viewBox="0 0 64 64" aria-hidden className="size-8 shrink-0">
        <rect width="64" height="64" rx="14" className="fill-primary" />
        <path d="M42 21.5a14 14 0 1 0 0 21" fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-primary-foreground" />
        <path d="M45 26c6-1 9 2 9 6-6 1-9-2-9-6z" className="fill-highlight" />
        <circle cx="46" cy="38" r="3.5" className="fill-highlight" />
      </svg>
      {markOnly ? <span className="sr-only">ConnectMint</span> : <span className="font-heading text-lg font-semibold">ConnectMint</span>}
    </span>
  );
}
