"use client";

import { ArrowRightIcon, CheckCircle2Icon, CircleIcon, PartyPopperIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { WelcomeChecklist as Checklist } from "@/lib/api/domains/setup/types";
import { formatInZone } from "@/lib/format/date";
import { completeWelcomeItemAction } from "../actions";

/** Progress and checklist rows (ONB-04). `compact` is the HOME-01 card variant. */
export function WelcomeChecklist({
  campId,
  slug,
  checklist,
  timeZone,
  compact = false,
}: {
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
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <p className="text-sm font-medium tabular">
          {data.doneCount} of {data.total} done
        </p>
        <Progress value={(data.doneCount / data.total) * 100} aria-label={`${data.doneCount} of ${data.total} done`} />
      </div>
      {!online ? <p className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to update your checklist.</p> : null}
      <ItemGroup className="gap-2">
        {rows.map((item) => (
          <Item key={item.key} variant="outline">
            <ItemMedia>
              {item.done ? (
                <CheckCircle2Icon aria-hidden className="text-[var(--spruce)]" />
              ) : (
                <CircleIcon aria-hidden className="text-muted-foreground" />
              )}
            </ItemMedia>
            <ItemContent>
              <ItemTitle>
                {item.label}
                <span className="sr-only">{item.done ? " (done)" : " (not done)"}</span>
              </ItemTitle>
              <ItemDescription>
                {item.done && item.doneAt ? `Done ${formatInZone(item.doneAt, "date", timeZone)}` : item.description}
              </ItemDescription>
            </ItemContent>
            <ItemActions className="flex-wrap">
              {item.manual && !item.done ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-11"
                  disabled={!online || pendingKey !== null}
                  onClick={() => mark(item.key)}
                >
                  {pendingKey === item.key ? <Spinner aria-hidden /> : null}
                  Mark as done
                </Button>
              ) : null}
              <Link
                href={item.href}
                aria-label={`Open: ${item.label}`}
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-control px-2 text-sm font-medium text-[var(--spruce)] hover:bg-muted"
              >
                <span className="hidden sm:inline" aria-hidden>
                  Open
                </span>
                <ArrowRightIcon aria-hidden className="size-4 sm:hidden" />
              </Link>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      {!compact ? (
        <div className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0">
          <ButtonLink href={home} className="min-h-11">
            Go to Home
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}
