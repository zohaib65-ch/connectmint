import { NavTabs } from "@/components/shared/data/NavTabs";
import { ButtonLink } from "@/components/shared/ButtonLink";
import type { HcCtx, StaffCtx } from "./HcGate";

export type HcTab = "overview" | "tasks" | "checklists" | "groceries" | "meals" | "attendance" | "recognition" | "people" | "repairs";

/** Section tabs for HCL-01…10 (scrolls sideways on phones). */
export function HcNav({ ctx, active }: { ctx: HcCtx; active: HcTab }) {
  const b = ctx.hcBase;
  const c = ctx.summary.counts;
  return (
    <NavTabs
      label="My household"
      active={active}
      className="mb-6"
      tabs={[
        { id: "overview", label: "Overview", href: b },
        { id: "tasks", label: "Tasks", href: `${b}/tasks`, count: c.awaitingVerification || undefined },
        { id: "checklists", label: "Checklists", href: `${b}/checklists` },
        { id: "groceries", label: "Groceries", href: `${b}/groceries`, count: c.groceryToReview || undefined },
        { id: "meals", label: "Meals", href: `${b}/meals` },
        { id: "attendance", label: "Check-ins and leave", href: `${b}/attendance`, count: c.leavePending || undefined },
        { id: "recognition", label: "Recognition", href: `${b}/recognition` },
        { id: "people", label: "People", href: `${b}/people` },
        { id: "repairs", label: "House repairs", href: `${b}/maintenance`, count: c.openRepairs || undefined },
      ]}
    />
  );
}

export type StaffTab = "today" | "calendar" | "tasks" | "groceries" | "leave" | "recognition" | "meals";

export const staffHref = (ctx: StaffCtx, path: string, extra = "") => {
  const q = ctx.active.length > 1 ? `?household=${ctx.employer.householdId}${extra ? `&${extra}` : ""}` : extra ? `?${extra}` : "";
  return `${ctx.staffBase}${path}${q}`;
};

/** Section tabs for STF-01…06. "Meals" shows only when the employer lets this staff member see the meal plan. */
export function StaffNav({ ctx, active }: { ctx: StaffCtx; active: StaffTab }) {
  const perms = ctx.employer.employment.permissions;
  const tabs = [
    { id: "today", label: "My checklist", href: staffHref(ctx, "") },
    { id: "calendar", label: "Work calendar", href: staffHref(ctx, "/calendar") },
    { id: "tasks", label: "Tasks", href: staffHref(ctx, "/tasks") },
    { id: "groceries", label: "Groceries", href: staffHref(ctx, "/groceries") },
    { id: "leave", label: "Leave", href: staffHref(ctx, "/leave") },
    { id: "recognition", label: "Recognition", href: staffHref(ctx, "/recognition") },
    ...(perms.includes("view_meal_plan") ? [{ id: "meals", label: "Meals", href: staffHref(ctx, "/meals") }] : []),
  ];
  return <NavTabs label="My work" active={active} className="mb-6" tabs={tabs} />;
}

/** Staff working for more than one household pick which one they're looking at. Each household's data stays separate. */
export function EmployerSwitcher({ ctx, path }: { ctx: StaffCtx; path: string }) {
  if (ctx.active.length < 2) return null;
  return (
    <div role="group" aria-label="Household" className="mb-4 flex flex-wrap gap-2">
      {ctx.active.map((e) => {
        const on = e.householdId === ctx.employer.householdId;
        return (
          <ButtonLink key={e.householdId} href={`${ctx.staffBase}${path}?household=${e.householdId}`} variant={on ? "default" : "outline"} aria-current={on ? "page" : undefined} className="min-h-11">
            House {e.houseNumber}
          </ButtonLink>
        );
      })}
    </div>
  );
}
