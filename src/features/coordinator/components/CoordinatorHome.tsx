import { CalendarClockIcon, ChevronRightIcon, UserCogIcon } from "lucide-react";
import Link from "next/link";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Card, CardContent } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SpendingMeter } from "@/features/admin/components/SpendingMeter";
import { delegationStatus, daysUntil } from "@/features/admin/components/DelegationsList";
import type { Delegation } from "@/lib/api/domains/delegations/types";

/** COO-01: the coordinator's delegations. Only active ones open a dashboard; revoked ones disappear from it at once. */
export function CoordinatorHome({ base, timeZone, items }: { base: string; timeZone: string; items: Delegation[] }) {
  const active = items.filter((d) => d.status === "active");
  const scheduled = items.filter((d) => d.status === "scheduled");
  const past = items.filter((d) => d.status === "revoked" || d.status === "expired");
  return (
    <div className="space-y-6">
      {active.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {active.map((d) => (
            <li key={d.id}>
              <Card className="h-full">
                <CardContent className="space-y-3">
                  <Link href={`${base}/coordinator/${d.id}`} className="flex items-start justify-between gap-3 hover:underline">
                    <span>
                      <span className="block font-heading text-lg font-semibold">{d.areaLabel}</span>
                      <span className="block text-[13px] text-muted-foreground">
                        {d.mode === "full" ? "Full control" : `${d.keys.length} tools`}
                        {d.committee ? ` · ${d.committee.name}` : ""}
                        {d.parentId ? " · Assistant" : ""}
                      </span>
                    </span>
                    <ChevronRightIcon aria-hidden className="mt-1 size-5 shrink-0" />
                  </Link>
                  {d.limit && d.used ? <SpendingMeter used={d.used} limit={d.limit} /> : null}
                  <p className="text-[13px] text-muted-foreground">
                    {d.expiresAt ? (
                      <>
                        Ends <DateText value={d.expiresAt} format="dateLong" timeZone={timeZone} />
                        {daysUntil(d.expiresAt) <= 14 ? ` (in ${daysUntil(d.expiresAt)} days)` : ""}
                      </>
                    ) : (
                      "No end date"
                    )}
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={UserCogIcon}
          title="No active delegations"
          description="When a camp admin gives you an area to coordinate, it appears here."
        />
      )}

      {scheduled.length ? (
        <section className="space-y-2">
          <h2 className="text-base">Starting soon</h2>
          <ul className="divide-y rounded-card border bg-card">
            {scheduled.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2">
                  <CalendarClockIcon aria-hidden className="size-4 text-muted-foreground" />
                  {d.areaLabel}
                </span>
                <span className="text-muted-foreground">
                  Starts <DateText value={d.startsAt} format="dateLong" timeZone={timeZone} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {past.length ? (
        <Collapsible>
          <CollapsibleTrigger className="min-h-11 text-sm font-medium underline-offset-4 hover:underline">
            Past delegations ({past.length})
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 divide-y rounded-card border bg-card">
              {past.map((d) => (
                <li key={d.id} className="px-4 py-3 text-sm">
                  <span className="flex items-center justify-between gap-2">
                    <span>{d.areaLabel}</span>
                    <StatusBadge status={delegationStatus[d.status].s} label={delegationStatus[d.status].l} size="sm" />
                  </span>
                  {d.endReason ? <span className="block text-[13px] text-muted-foreground">{d.endReason}</span> : null}
                </li>
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </div>
  );
}
