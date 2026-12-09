import Link from "next/link";
import { ChevronRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { DateText } from "@/components/shared/display/DateText";
import type { Notice } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { noticeStyle } from "./notice-style";
import { MetaLine } from "@/components/shared/display/MetaLine";

/** Notices with the three treatments, the author and the viewer's RSVP state. Rows open the notice's href. */
export function NoticeList({ notices, timeZone }: { notices: Notice[]; timeZone: string }) {
  return (
    <ul className="divide-y overflow-hidden rounded-card border bg-card shadow-card">
      {notices.map((n) => (
        <li key={n.id}>
          <NoticeRow notice={n} timeZone={timeZone} />
        </li>
      ))}
    </ul>
  );
}

export function NoticeRow({ notice: n, timeZone, banner }: { notice: Notice; timeZone: string; banner?: boolean }) {
  const style = noticeStyle[n.kind];
  const Icon = style.icon;
  return (
    <Link
      href={n.href}
      className={cn(
        "group flex min-h-11 items-start gap-3 px-4 py-4 transition-colors hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
        banner && cn(style.surface, "items-center rounded-card border border-l-[3px] py-2.5 shadow-none"),
      )}
    >
      {banner ? (
        <Icon aria-hidden className={cn("size-5 shrink-0", style.iconClass)} />
      ) : (
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent">
          <Icon className={cn("size-5", style.iconClass)} />
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className={cn("flex flex-wrap items-center gap-2 font-semibold", banner && "text-sm font-medium")}>
          {style.label ? (
            <Badge variant="secondary" className="font-medium">
              {style.label}
              <span className="sr-only">:</span>
            </Badge>
          ) : null}
          {n.title}
        </p>
        {banner ? null : <p className="line-clamp-2 text-sm text-muted-foreground">{n.excerpt}</p>}
        <p className="text-[13px] text-muted-foreground">
          <MetaLine>
            {banner ? null : (
              <>
                {n.author.name}, {n.author.roleLabel}
              </>
            )}
            <DateText value={n.publishedAt} format="relative" timeZone={timeZone} />
            {banner ? <span className="font-medium text-foreground underline underline-offset-4">View notice</span> : null}
          </MetaLine>
        </p>
        {n.rsvp?.myResponse === "going" ? <StatusBadge status="registered" label="Going" size="sm" /> : null}
        {n.rsvp?.myResponse === "not_going" ? <StatusBadge status="not_riding" label="Not going" size="sm" /> : null}
        {n.rsvp?.enabled && !n.rsvp.myResponse ? <StatusBadge status="pending" label="RSVP" size="sm" /> : null}
      </div>
      {banner ? null : (
        <ChevronRightIcon
          aria-hidden
          className="mt-2.5 size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        />
      )}
    </Link>
  );
}
