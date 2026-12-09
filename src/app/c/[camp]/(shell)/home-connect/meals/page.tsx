import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getHcMeals } from "@/features/home-connect/api";
import { HcGate, hcProblem } from "@/features/home-connect/components/HcGate";
import { HcNav } from "@/features/home-connect/components/HcNav";
import { MealPlanScreen } from "@/features/home-connect/components/MealPlanScreen";
import { isDate, mondayOf } from "@/features/home-connect/labels";

export const metadata: Metadata = { title: "Meal plan" };

/** HCL-08 Weekly meal plan. `?week=` is any date in the week. Staff read it from their workspace. */
export default async function MealsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  return (
    <HcGate params={params} title="Meal plan" staff="meals">
      {async (ctx) => {
        const crumbs = [{ label: "My household", href: ctx.hcBase }, { label: "Meals" }];
        const weekStart = mondayOf(isDate(week) ? week : ctx.summary.date);
        const r = await getHcMeals(ctx.campId, weekStart);
        if (!r.ok) return hcProblem(ctx, r.problem, "Meal plan", { breadcrumbs: crumbs, errorTitle: "We couldn’t load the meal plan" });
        return (
          <>
            <PageHeader title="Meal plan" description="Plan the week’s meals. A meal can add its ingredients to the grocery list." breadcrumbs={crumbs} />
            <HcNav ctx={ctx} active="meals" />
            <MealPlanScreen ctx={{ campId: ctx.campId, weekBase: `${ctx.hcBase}/meals?week=`, today: ctx.summary.date, readOnly: false, groceriesHref: `${ctx.hcBase}/groceries` }} plan={r.data} />
          </>
        );
      }}
    </HcGate>
  );
}
