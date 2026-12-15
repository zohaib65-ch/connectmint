import { ArrowUpCircleIcon, ExternalLinkIcon, ListPlusIcon, SearchIcon, ShoppingCartIcon, UserPlusIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { AppChart } from "@/components/shared/charts/AppChart";
import { ChartCard } from "@/components/shared/charts/ChartCard";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup, type Stat } from "@/components/shared/data/StatGroup";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import type { Household, HouseholdStaff, HouseholdTask, Property } from "@/lib/api/domains/households/types";
import { fmtDate, jobRoleLabel } from "@/features/home-connect/labels";
import { can, planLabel, staffStatusBadge } from "../labels";
import { PlanStatusBadge, RoleBadge } from "./HouseholdBits";

export function HouseholdOverview({
  household: h,
  staff,
  tasks,
  properties,
  payroll,
}: {
  household: Household;
  staff: HouseholdStaff[];
  tasks: HouseholdTask[];
  properties: Property[];
  /** From the Payroll salary records; null when the viewer can't see payroll. */
  payroll: { amountMinor: number; counted: number; total: number } | null;
}) {
  const base = `/homeconnect/${h.slug}`;
  const current = staff.filter((s) => s.status !== "ended");
  const lite = h.subscription.plan === "lite";
  const stats: Stat[] = [
    { label: "Staff", value: h.counts.activeStaff, href: `${base}/staff`, hint: `${current.filter((s) => s.status === "on_leave").length} on leave` },
    { label: "Tasks", value: tasks.length, href: `${base}/tasks` },
    { label: "Properties", value: properties.length, href: `${base}/properties` },
    { label: "Family", value: h.counts.members, href: `${base}/members` },
  ];
  const keptFromLite = staff.filter((s) => s.source === "lite").length + tasks.filter((t) => t.source === "lite").length;

  return (
    <div className="space-y-6">
      <PageHeader
        title={h.name}
        description={h.camp ? `HomeConnect for House ${h.camp.houseNumber}, ${h.camp.name}.` : "Your household, family and staff in one place."}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <RoleBadge role={h.viewer.role} />
            <PlanStatusBadge subscription={h.subscription} />
          </div>
        }
      />

      {!lite && (can(h, "staff.manage") || can(h, "tasks.manage") || can(h, "groceries.approve")) ? (
        <div role="group" aria-label="Quick actions" className="flex flex-wrap gap-2">
          {can(h, "staff.manage") ? (
            <ButtonLink href={`${base}/staff?invite=1`} variant="outline" className="min-h-11">
              <UserPlusIcon aria-hidden />
              Add staff
            </ButtonLink>
          ) : null}
          {can(h, "staff.manage") ? (
            <ButtonLink href={`${base}/tasks?new=1`} variant="outline" className="min-h-11">
              <ListPlusIcon aria-hidden />
              Add task
            </ButtonLink>
          ) : null}
          {can(h, "groceries.approve") ? (
            <ButtonLink href={`${base}/groceries`} variant="outline" className="min-h-11">
              <ShoppingCartIcon aria-hidden />
              Grocery list
            </ButtonLink>
          ) : null}
          {can(h, "staff.manage") ? (
            <ButtonLink href={`${base}/hiring`} variant="outline" className="min-h-11">
              <SearchIcon aria-hidden />
              Find staff
            </ButtonLink>
          ) : null}
        </div>
      ) : null}

      {h.upgradedOn ? (
        <Alert>
          <AlertTitle>Upgraded from HomeConnect Lite on {fmtDate(h.upgradedOn, "long")}</AlertTitle>
          <AlertDescription>
            {keptFromLite} staff and task records carried over as they were: the same records, nothing recreated. Lite groceries, checklists and meals are unchanged in your camp’s HomeConnect.
          </AlertDescription>
        </Alert>
      ) : null}

      {lite ? (
        <Alert>
          <ArrowUpCircleIcon aria-hidden />
          <AlertTitle>You’re on HomeConnect Lite</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>Lite comes with your camp. Full HomeConnect adds family roles, staff documents, payroll and more than one property, on this same household.</p>
            {can(h, "billing.manage") ? <ButtonLink href={`${base}/upgrade`} size="sm">See what’s kept and upgrade</ButtonLink> : <p>Ask the household owner to upgrade.</p>}
          </AlertDescription>
        </Alert>
      ) : null}

      <StatGroup stats={stats} label="Household summary" />

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Tasks by property"
          description="Recurring and one-time tasks at each property."
          state={tasks.length ? "ready" : "empty"}
          copy={{ empty: { title: "No tasks yet", description: "Tasks you assign to staff show here by property." } }}
        >
          <AppChart
            type="bar"
            labels={properties.map((p) => p.name)}
            datasets={[{ label: "Tasks", data: properties.map((p) => tasks.filter((t) => t.propertyId === p.id).length) }]}
            ariaLabel={`Tasks by property: ${properties.map((p) => `${p.name} ${tasks.filter((t) => t.propertyId === p.id).length}`).join(", ")}`}
            height={240}
          />
        </ChartCard>

        <SectionCard
          title="Staff today"
          action={
            can(h, "staff.manage") && !lite ? (
              <ButtonLink href={`${base}/staff?invite=1`} size="sm" variant="outline">
                <UserPlusIcon aria-hidden />
                Invite staff
              </ButtonLink>
            ) : null
          }
        >
          {current.length === 0 ? (
            <EmptyState
              icon={UserPlusIcon}
              title="No staff yet"
              description="Invite your housekeeper, cook, driver or anyone who works for your household."
              action={can(h, "staff.manage") && !lite ? <ButtonLink href={`${base}/staff?invite=1`}>Invite staff</ButtonLink> : undefined}
            />
          ) : (
            <ItemGroup>
              {current.slice(0, 6).map((s) => (
                <Item key={s.id} size="sm" className="px-0">
                  <ItemContent>
                    <ItemTitle>{s.name}</ItemTitle>
                    <ItemDescription>
                      {s.jobTitle ?? jobRoleLabel[s.jobRole]}
                      {s.status === "on_leave" && s.leaveUntil ? ` · back ${fmtDate(s.leaveUntil, "dayMonth")}` : ""}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <StatusBadge size="sm" {...staffStatusBadge[s.status]} />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </SectionCard>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <SectionCard title="Plan">
          <p className="font-medium">{planLabel[h.subscription.plan]}</p>
          <p className="text-sm text-muted-foreground">
            {h.subscription.status === "none"
              ? "Included with your camp’s plan."
              : h.subscription.trialEndsOn && h.subscription.status === "trialing"
                ? `Trial until ${fmtDate(h.subscription.trialEndsOn, "long")}.`
                : h.subscription.renewsOn
                  ? `Renews ${fmtDate(h.subscription.renewsOn, "long")}.`
                  : ""}
          </p>
          {can(h, "billing.manage") && !lite ? (
            <ButtonLink href={`${base}/billing`} variant="outline" size="sm" className="mt-3">
              Plan and billing
            </ButtonLink>
          ) : null}
        </SectionCard>
        {payroll ? (
          <SectionCard title="Monthly payroll" action={<ButtonLink href={`${base}/payroll?tab=records`} size="sm" variant="outline">Open Payroll</ButtonLink>}>
            <MoneyText value={{ amountMinor: payroll.amountMinor, currency: h.currency }} emphasis className="text-2xl" />
            <p className="text-sm text-muted-foreground">
              Monthly salaries from Payroll ({payroll.counted} of {payroll.total} pay records). Hourly and weekly pay isn’t included.
            </p>
          </SectionCard>
        ) : h.camp ? (
          <SectionCard title="Your camp">
            <p className="text-sm text-muted-foreground">Groceries, checklists and meals keep working in {h.camp.name}, as before.</p>
            <ButtonLink href={`/c/${h.camp.slug}/home-connect`} variant="outline" size="sm" className="mt-3">
              <ExternalLinkIcon aria-hidden />
              Open in {h.camp.name}
            </ButtonLink>
          </SectionCard>
        ) : null}
      </div>
    </div>
  );
}
