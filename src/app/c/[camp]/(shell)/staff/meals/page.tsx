import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getStaffMeals } from "@/features/home-connect/api";
import { hcProblem, StaffGate } from "@/features/home-connect/components/HcGate";
import { EmployerSwitcher, StaffNav } from "@/features/home-connect/components/HcNav";
import { MealPlanScreen } from "@/features/home-connect/components/MealPlanScreen";
import { isDate, mondayOf } from "@/features/home-connect/labels";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Meal plan" };

/** HCL-08 read-only for staff whose role includes "See the meal plan". */
export default async function StaffMealsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ household?: string; week?: string }> }) {
  const sp = await searchParams;
  return (
    <StaffGate params={params} household={sp.household} title="Meal plan">
      {async (ctx) => {
        const crumbs = [{ label: "My work", href: ctx.staffBase }, { label: "Meal plan" }];
        if (!ctx.employer.employment.permissions.includes("view_meal_plan"))
          return (
            <>
              <PageHeader title="Meal plan" breadcrumbs={crumbs} />
              <PermissionDenied reason="Your employer hasn’t shared the meal plan with you. Ask them to change your role in HomeConnect." backHref={ctx.staffBase} backLabel="Go to My work" />
            </>
          );
        const today = localDateInZone(new Date(), ctx.timeZone);
        const weekStart = mondayOf(isDate(sp.week) ? sp.week : today);
        const r = await getStaffMeals(ctx.campId, ctx.employer.householdId, weekStart);
        if (!r.ok) return hcProblem(ctx, r.problem, "Meal plan", { breadcrumbs: crumbs, errorTitle: "We couldn’t load the meal plan" });
        const hq = ctx.active.length > 1 ? `household=${ctx.employer.householdId}&` : "";
        return (
          <>
            <PageHeader title="Meal plan" description={`House ${ctx.employer.houseNumber}`} breadcrumbs={crumbs} />
            <EmployerSwitcher ctx={ctx} path="/meals" />
            <StaffNav ctx={ctx} active="meals" />
            <MealPlanScreen ctx={{ campId: ctx.campId, weekBase: `${ctx.staffBase}/meals?${hq}week=`, today, readOnly: true }} plan={r.data} />
          </>
        );
      }}
    </StaffGate>
  );
}
