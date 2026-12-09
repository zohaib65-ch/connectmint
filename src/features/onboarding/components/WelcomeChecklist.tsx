"use client";

import {
  ArrowRightIcon,
  BellIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  CameraIcon,
  CheckCircle2Icon,
  CheckIcon,
  IdCardIcon,
  MapIcon,
  MessageSquareIcon,
  PartyPopperIcon,
  SparklesIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { WelcomeChecklist as Checklist } from "@/lib/api/domains/setup/types";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";
import { completeWelcomeItemAction } from "../actions";

/** Progress and checklist rows (ONB-04). `compact` is the HOME-01 card variant. */
export function WelcomeChecklist({
  campId,
  slug,
  checklist,
  timeZone,
  campName,
  compact = false,
}: {
  campName?: string;
  campId: string;
  slug: string;
  checklist: Checklist;
  timeZone: string;
  compact?: boolean;
}) {
  const router = useRouter();
  const online = useOnline();
  const [data, setData] = useState(checklist);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const home = `/c/${slug}/home`;

  if (data.doneCount >= data.total)
    return (
      <EmptyState
        icon={PartyPopperIcon}
        title="All done"
        description="Your welcome checklist is complete. You've done everything we suggest for new residents."
        action={<ButtonLink href={home}>Go to Home</ButtonLink>}
      />
    );

  const mark = (key: string) => {
    setPendingKey(key);
    startTransition(async () => {
      const r = await completeWelcomeItemAction(campId, slug, key);
      setPendingKey(null);
      if (r.ok) {
        setData(r.data);
        toast.add({ title: "Marked as done", type: "success" });
        router.refresh();
      } else toast.add({ title: "Not updated", description: r.problem.detail ?? "Try again.", type: "error" });
    });
  };

  const rows = compact ? data.items.filter((i) => !i.done).slice(0, 3) : data.items;
  const pct = Math.round((data.doneCount / data.total) * 100);
  return (
    <div className="space-y-4">
      {compact ? (
        <Progress value={pct} aria-label={`${data.doneCount} of ${data.total} done`} />
      ) : (
        <section
          aria-label="Your progress"
          className="relative overflow-hidden rounded-card bg-primary p-5 text-primary-foreground shadow-card sm:p-6"
        >
          <div className="flex items-center gap-4">
            <div className="min-w-0 flex-1 space-y-2">
              <BrandLogo variant="on-dark" className="h-7" />
              <p className="font-heading text-xl font-semibold sm:text-2xl">Welcome to {campName ?? "your community"}!</p>
              <p className="text-sm text-primary-foreground/80">A few first things to help you settle in.</p>
            </div>
            <ProgressRing value={pct} label={`${data.doneCount} of ${data.total}`} />
          </div>
        </section>
      )}
      {!online ? <p className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to update your checklist.</p> : null}
      <ul className="space-y-2">
        {rows.map((item) => {
          const Icon = itemIcons[item.key] ?? SparklesIcon;
          return (
            <li
              key={item.key}
              className={cn(
                "flex items-center gap-3 rounded-card border bg-card p-3 shadow-card transition-opacity sm:p-4",
                item.done && "opacity-60 shadow-none",
              )}
            >
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-full",
                  item.done ? "bg-success-soft text-success" : "bg-accent text-primary",
                )}
              >
                {item.done ? <CheckIcon aria-hidden className="size-5" /> : <Icon aria-hidden className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("font-medium", item.done && "line-through decoration-muted-foreground/50")}>
                  {item.label}
                  <span className="sr-only">{item.done ? " (done)" : " (not done)"}</span>
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {item.done && item.doneAt ? `Done ${formatInZone(item.doneAt, "date", timeZone)}` : item.description}
                </p>
              </div>
              {item.done ? (
                <CheckCircle2Icon aria-hidden className="size-6 shrink-0 text-success" />
              ) : (
                <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                  {item.manual ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="h-11"
                      disabled={!online || pendingKey !== null}
                      onClick={() => mark(item.key)}
                    >
                      {pendingKey === item.key ? <Spinner aria-hidden /> : null}
                      Mark done
                    </Button>
                  ) : null}
                  <ButtonLink
                    href={item.href}
                    variant={item.manual ? "ghost" : "default"}
                    className="h-11"
                    aria-label={`${setupKeys.has(item.key) ? "Set up" : "Open"}: ${item.label}`}
                  >
                    {setupKeys.has(item.key) ? "Set up" : "Open"}
                  </ButtonLink>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!compact ? (
        <div className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
          <ButtonLink href={home} className="h-11 w-full sm:w-auto">
            Go to Home
            <ArrowRightIcon aria-hidden />
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}

const itemIcons: Record<string, LucideIcon> = {
  rules: BookOpenIcon,
  map: MapIcon,
  notifications: BellIcon,
  groups: UsersIcon,
  wall: MessageSquareIcon,
  profile: CameraIcon,
  calendar: CalendarDaysIcon,
  access_card: IdCardIcon,
};
const setupKeys = new Set(["notifications", "profile"]);

/** Circular progress (SVG), labelled for screen readers. */
function ProgressRing({ value, label }: { value: number; label: string }) {
  const r = 30;
  const c = 2 * Math.PI * r;
  return (
    <div role="img" aria-label={`${label} done`} className="relative size-20 shrink-0 sm:size-24">
      <svg viewBox="0 0 72 72" className="size-full -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" strokeWidth="7" className="stroke-primary-foreground/20" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          strokeWidth="7"
          strokeLinecap="round"
          className="stroke-highlight"
          strokeDasharray={c}
          strokeDashoffset={c - (c * value) / 100}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
        <span className="text-base font-semibold tabular sm:text-lg">{label}</span>
        <span className="text-[11px] text-primary-foreground/80">done</span>
      </span>
    </div>
  );
}
