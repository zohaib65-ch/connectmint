import { ChevronRightIcon, LockIcon } from "lucide-react";
import Link from "next/link";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { SpendingMeter } from "@/features/admin/components/SpendingMeter";
import { daysUntil } from "@/features/admin/components/DelegationsList";
import type { MyDelegation } from "@/lib/api/domains/delegations/types";
import { featureLabels } from "@/lib/entitlements/feature-labels";
import { AppointAssistant } from "./AppointAssistant";

/** COO-02: one delegation's dashboard. Only the tools in scope appear; plan-locked ones show PlanGate. */
export function CoordinatorDashboard({
  campId,
  base,
  timeZone,
  d,
  features,
  isAdmin,
}: {
  campId: string;
  base: string;
  timeZone: string;
  d: MyDelegation;
  features: readonly string[];
  isAdmin: boolean;
}) {
  const ending = d.expiresAt ? daysUntil(d.expiresAt) : null;
  const canAssist = d.allowAssistants && d.keys.includes("assistants.assign");
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-1">
            <p className="text-[13px] text-muted-foreground">Delegation ends</p>
            <p className="font-heading text-lg font-semibold">
              {d.expiresAt ? <DateText value={d.expiresAt} format="dateLong" timeZone={timeZone} /> : "No end date"}
            </p>
            {ending !== null && ending <= 14 ? (
              <Badge variant="outline">In {ending} days. Ask your camp admin if you need longer.</Badge>
            ) : null}
          </CardContent>
        </Card>
        {d.limit && d.used ? (
          <Card>
            <CardContent>
              <SpendingMeter used={d.used} limit={d.limit} />
            </CardContent>
          </Card>
        ) : null}
      </div>

      <section aria-labelledby="tools-title" className="space-y-3">
        <h2 id="tools-title" className="text-base">
          Your tools
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.tiles.map((t) =>
            t.locked ? (
              <li key={t.key}>
                <Card className="h-full">
                  <CardContent className="space-y-2">
                    <p className="flex items-center gap-2 font-medium">
                      <LockIcon aria-hidden className="size-4" />
                      {t.label}
                    </p>
                    <PlanGate
                      feature={t.locked}
                      featureName={featureLabels[t.locked]}
                      features={features}
                      isAdmin={isAdmin}
                      billingHref={`${base}/admin/billing`}
                    >
                      {null}
                    </PlanGate>
                  </CardContent>
                </Card>
              </li>
            ) : (
              <li key={t.key}>
                {t.href ? (
                  <Link
                    href={`${base}${t.href}`}
                    className="flex h-full min-h-24 items-start justify-between gap-3 rounded-card border bg-card p-4 shadow-card hover:bg-muted/40"
                  >
                    <span>
                      <span className="block font-medium">{t.label}</span>
                      <span className="block text-[13px] text-muted-foreground">{t.description}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      {t.count ? <Badge>{t.count}</Badge> : null}
                      <ChevronRightIcon aria-hidden className="size-4" />
                    </span>
                  </Link>
                ) : (
                  <div className="h-full min-h-24 rounded-card border bg-card p-4 shadow-card">
                    <span className="block font-medium">{t.label}</span>
                    <span className="block text-[13px] text-muted-foreground">{t.description}</span>
                  </div>
                )}
              </li>
            ),
          )}
        </ul>
      </section>

      {d.assistants.length || canAssist ? (
        <SectionCard title="Your assistants" action={canAssist ? <AppointAssistant campId={campId} d={d} /> : undefined}>
          {!d.assistants.length ? (
            <p className="text-sm text-muted-foreground">
              No assistants yet. They help with the tools you choose and lose them when your delegation ends.
            </p>
          ) : null}
          <ul className="divide-y text-sm">
            {d.assistants.map((a) => (
              <li key={a.id} className="flex min-h-11 items-center justify-between py-2">
                {a.name}
                <span className="text-muted-foreground">
                  {a.status === "active" ? "Active" : a.status === "scheduled" ? "Starting soon" : "Ended"}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <section className="space-y-3">
        <h2 className="text-base">Recent activity</h2>
        {d.activity.length ? (
          <ul className="divide-y rounded-card border bg-card">
            {d.activity.map((a) => (
              <li key={a.id} className="px-4 py-3 text-sm">
                <span className="font-medium">{a.action}</span>
                {a.target ? `: ${a.target}` : ""}
                <span className="block text-[13px] text-muted-foreground">
                  {a.actor} · <DateText value={a.at} format="relative" timeZone={timeZone} />
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing yet. What you do with these tools shows here.</p>
        )}
      </section>
    </div>
  );
}
