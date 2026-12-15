import type { ReactNode } from "react";
import type { Crumb } from "@/components/layout/PageHeader";
import { getHcSummary } from "@/features/home-connect/api";
import type { HouseholdSummary } from "@/lib/api/domains/home-connect/types";
import type { HouseholdFeature, HouseholdPermission } from "@/lib/api/domains/households/types";
import { standaloneScope } from "@/lib/api/scope";
import { getProperties } from "../api";
import { can } from "../labels";
import { HouseholdGate, HouseholdProblem, type HhCtx } from "./HouseholdGate";

/** What the shared HomeConnect screens need, for a standalone household (scope "hh:<id>" instead of a camp id). */
export type FullCtx = HhCtx & {
  scope: string;
  summary: HouseholdSummary;
  hc: { campId: string; hcBase: string; householdId: string; currency: string; manager: boolean; today: string; timeZone: string; base: string };
  properties: { id: string; name: string }[];
};

/**
 * Membership and role (HouseholdGate), then the household's HomeConnect: a camp Lite household sees the upgrade
 * PlanGate here (Lite keeps working in the camp), a lapsed plan sees the billing PlanGate. Loads the summary once so
 * every screen gets today's date in the household's time zone.
 */
export async function FullHcGate({
  params,
  title,
  permission,
  feature,
  breadcrumbs,
  children,
}: {
  params: Promise<{ household: string }>;
  title: string;
  permission?: HouseholdPermission;
  feature?: HouseholdFeature;
  breadcrumbs?: Crumb[];
  children: (ctx: FullCtx) => ReactNode;
}) {
  return (
    <HouseholdGate params={params} title={title} permission={permission} feature={feature}>
      {async ({ household, base }) => {
        const scope = standaloneScope(household.id);
        const summary = await getHcSummary(scope);
        if (!summary.ok) return <HouseholdProblem base={base} problem={{ ...summary.problem, feature: "hc.core" } as typeof summary.problem} title={title} breadcrumbs={breadcrumbs} household={household} />;
        const props = await getProperties(household.id);
        return children({
          household,
          base,
          scope,
          summary: summary.data,
          properties: props.ok ? props.data.map((p) => ({ id: p.id, name: p.name })) : [],
          hc: {
            campId: scope,
            hcBase: base,
            householdId: household.id,
            currency: household.currency,
            manager: can(household, "staff.manage"),
            today: summary.data.date,
            timeZone: household.timeZone,
            base,
          },
        });
      }}
    </HouseholdGate>
  );
}
