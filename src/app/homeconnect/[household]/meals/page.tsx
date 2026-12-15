import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { getHcMeals, getHcMealSuggestions, getHcNutrition } from "@/features/home-connect/api";
import { MealPlanScreen } from "@/features/home-connect/components/MealPlanScreen";
import { FullHcGate } from "@/features/households/components/FullHcGate";
import { MealIdeas, NutritionPanel } from "@/features/households/components/FullMeals";
import { HouseholdPlanGate, HouseholdProblem } from "@/features/households/components/HouseholdGate";

export const metadata: Metadata = { title: "Meals" };

const isDate = (v?: string) => Boolean(v && /^\d{4}-\d{2}-\d{2}$/.test(v));
function mondayOf(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/**
 * Weekly meal planner (shared with Lite), AI meal ideas from preferences, pantry and budget (accepted meals can add
 * their ingredients to groceries), and nutrition preferences per family member.
 */
export default function HouseholdMealsPage({ params, searchParams }: { params: Promise<{ household: string }>; searchParams: Promise<{ week?: string; tab?: string }> }) {
  return (
    <FullHcGate params={params} title="Meals">
      {async (ctx) => {
        const { week, tab: t } = await searchParams;
        const tab = t === "preferences" ? "preferences" : "plan";
        const weekStart = mondayOf(isDate(week) ? week! : ctx.hc.today);
        const fullCtx = { campId: ctx.scope, manager: ctx.hc.manager, viewerId: ctx.household.viewer.personId };
        const tabs = (
          <NavTabs
            label="Meal views"
            active={tab}
            tabs={[
              { id: "plan", label: "Meal plan", href: `${ctx.base}/meals?week=${weekStart}` },
              { id: "preferences", label: "Nutrition preferences", href: `${ctx.base}/meals?tab=preferences` },
            ]}
          />
        );
        if (tab === "preferences") {
          const n = await getHcNutrition(ctx.scope);
          return (
            <>
              <PageHeader title="Meals" description="Diets, allergies and dislikes for each person. Meal ideas follow them." />
              <div className="grid gap-4">
                {tabs}
                {n.ok ? <NutritionPanel ctx={fullCtx} items={n.data} /> : <HouseholdProblem base={ctx.base} problem={n.problem} title="Nutrition preferences" household={ctx.household} header={false} />}
              </div>
            </>
          );
        }
        const [r, ideas] = await Promise.all([getHcMeals(ctx.scope, weekStart), getHcMealSuggestions(ctx.scope, weekStart)]);
        if (!r.ok) return <HouseholdProblem base={ctx.base} problem={r.problem} title="Meals" household={ctx.household} />;
        const thisOrLater = weekStart >= mondayOf(ctx.hc.today);
        return (
          <>
            <PageHeader title="Meals" description="Plan the week’s meals. A meal can add its ingredients to the grocery list." />
            <div className="grid gap-6">
              {tabs}
              {thisOrLater ? (
                ideas.ok ? (
                  <MealIdeas ctx={fullCtx} set={ideas.data} />
                ) : ideas.problem.status === 423 ? (
                  <HouseholdPlanGate household={ctx.household} feature="hc.ai" />
                ) : (
                  <HouseholdProblem base={ctx.base} problem={ideas.problem} title="Meal ideas" household={ctx.household} header={false} />
                )
              ) : null}
              <MealPlanScreen ctx={{ campId: ctx.scope, weekBase: `${ctx.base}/meals?week=`, today: ctx.hc.today, readOnly: false, groceriesHref: `${ctx.base}/groceries` }} plan={r.data} />
            </div>
          </>
        );
      }}
    </FullHcGate>
  );
}
