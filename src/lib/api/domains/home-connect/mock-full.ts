// Full HomeConnect mock (M3 Batch 2): grocery budgets, recurring orders, pantry low-stock levels, nutrition
// preferences, AI meal suggestions, timesheets, leave balances and leave the household records for staff without an
// account. Standalone households only (scope "hh:<householdId>"); a camp Lite household gets 423 plan_locked.
// Everything else (tasks, checklists, groceries, meals, check-ins, leave decisions) is the shared Lite adapter.
import "server-only";
import { defineDomainStore, delay } from "../../mock/core";
import { forbidden, notFound, problem, validation } from "../../errors";
import type { StoredGrocery, StoredLeave } from "../../mock/seeds/home-connect";
import { groceryBudgetHistory, groceryBudgets, leaveAllowances, mealIdeas, nutritionPreferences, recurringOrders, type SeedRecurringOrder } from "@/demo-data/households";
import { addDays } from "@/components/shared/data/calendar-utils";
import { localDateInZone, minutesInZone } from "@/lib/format/date";
import type { HomeConnectApi } from "./contract";
import { attendanceDto, leaveDto, money } from "./mock-dto";
import { attendanceRows, checkWeekStart, mealPlanDto, openDuplicate } from "./mock-home";
import { emitHc, hcCurrency, hcDb, hcToday, householdAdults, householdWho, minutes, nextId, nowIso, once, personRef, staffRecordFor, type HouseholdWho } from "./mock-shared";
import type {
  GroceryBudgetReport,
  Ingredient,
  LeaveBalance,
  MealSuggestion,
  NutritionPreference,
  RecurringEvery,
  RecurringOrder,
  TimesheetRow,
  Weekday,
} from "./types";

type StoredOrder = Omit<SeedRecurringOrder, "nextD"> & { nextDate: string; lastRunOn?: string; version: number };
type StoredNutrition = { householdId: string; personId: string; diets: string[]; allergies: string[]; dislikes: string[]; notes?: string; version: number };

const fullDb = defineDomainStore("home-connect-full", () => {
  const budgets = new Map<string, number>();
  for (const b of groceryBudgets) budgets.set(`${b.householdId}~${b.label}`, b.monthlyMinor);
  const orders = new Map<string, StoredOrder>();
  for (const o of recurringOrders) {
    const { nextD, ...rest } = o;
    orders.set(o.id, { ...rest, items: o.items.map((i) => ({ ...i })), nextDate: addDays(hcToday(o.householdId), nextD), version: 1 });
  }
  const nutrition = new Map<string, StoredNutrition>();
  for (const n of nutritionPreferences) nutrition.set(`${n.householdId}~${n.personId}`, { ...n, diets: [...n.diets], allergies: [...n.allergies], dislikes: [...n.dislikes], version: 1 });
  return { budgets, orders, nutrition };
});

const bad = (field: string, message: string) => validation([{ field, code: "invalid", message }]);
const stale = (current: unknown, what: string) => problem(412, "version_mismatch", "Changed by someone else", `${what} changed since you opened it. Review the latest version and try again.`, { current });

/** Full HomeConnect only: a camp Lite household keeps Lite until it upgrades. */
function full(w: HouseholdWho) {
  if (!w.standalone) throw problem(423, "plan_locked", "Full HomeConnect", "This is part of full HomeConnect. Upgrade your household to use it.", { feature: "hc.core" } as never);
  return w.standalone;
}
function needPerm(w: HouseholdWho, permission: string, message: string) {
  if (!full(w).permissions.includes(permission)) throw forbidden(message);
}
function needManager(w: HouseholdWho, what: string) {
  full(w);
  if (!w.manager) throw forbidden(`Only people who manage staff can ${what}.`);
}

// ---- Budgets ----------------------------------------------------------------------------------------------------

const monthOf = (iso: string, tz: string) => localDateInZone(new Date(iso), tz).slice(0, 7);
const monthsBack = (month: string, n: number) => {
  const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 - n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** Spent by budget label in a month: purchased items on the household's lists, plus earlier months' history. */
function spentIn(w: HouseholdWho, month: string): Map<string, number> {
  const out = new Map<string, number>();
  const add = (label: string, minor: number) => out.set(label, (out.get(label) ?? 0) + minor);
  const db = hcDb();
  for (const l of db.lists.values()) {
    if (l.householdId !== w.householdId) continue;
    for (const [itemId, p] of Object.entries(l.purchases)) {
      if (p.state !== "purchased" || monthOf(p.at, w.tz) !== month) continue;
      const g = db.groceries.get(itemId);
      add(g?.budgetLabel ?? "", p.actualCost?.amountMinor ?? g?.estimatedCost?.amountMinor ?? 0);
    }
  }
  const current = w.today.slice(0, 7);
  for (const h of groceryBudgetHistory) if (h.householdId === w.householdId && monthsBack(current, h.monthsAgo) === month) add(h.label, h.spentMinor);
  return out;
}

/** Grocery spending in a month, the same figure the grocery Budgets tab shows (household budgets read it, Batch 3). */
export function groceryActualMinor(householdId: string, tz: string, today: string, month: string): number {
  return [...spentIn({ householdId, tz, today } as HouseholdWho, month).values()].reduce((a, b) => a + b, 0);
}

function budgetReport(w: HouseholdWho, month: string): GroceryBudgetReport {
  const db = fullDb();
  const labels = [...db.budgets.entries()].filter(([k]) => k.startsWith(`${w.householdId}~`)).map(([k, v]) => ({ label: k.slice(w.householdId.length + 1), minor: v }));
  const spent = spentIn(w, month);
  const total = labels.reduce((n, l) => n + l.minor, 0);
  const history = [5, 4, 3, 2, 1, 0].map((n) => {
    const m = monthsBack(month, n);
    const s = spentIn(w, m);
    return { month: m, budget: money(total, w.currency), spent: money([...s.values()].reduce((a, b) => a + b, 0), w.currency) };
  });
  const budgeted = new Set(labels.map((l) => l.label));
  const unbudgeted = [...spent.entries()].filter(([k]) => !budgeted.has(k)).reduce((n, [, v]) => n + v, 0);
  return {
    month,
    budgets: labels.sort((a, b) => b.minor - a.minor).map((l) => ({ label: l.label, budget: money(l.minor, w.currency), spent: money(spent.get(l.label) ?? 0, w.currency) })),
    history,
    unbudgetedSpent: money(unbudgeted, w.currency),
  };
}

// ---- Recurring orders -------------------------------------------------------------------------------------------

const UNITS = ["each", "pack", "kg", "g", "l", "ml", "dozen", "bunch"];
const CATEGORIES = ["produce", "dairy", "meat_fish", "bakery", "pantry", "frozen", "household", "personal_care", "other"];
const WEEKDAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

function orderDto(o: StoredOrder): RecurringOrder {
  const currency = hcCurrency(o.householdId);
  return {
    id: o.id,
    title: o.title,
    store: o.store,
    every: o.every,
    weekday: o.weekday,
    nextDate: o.nextDate,
    shopper: personRef(o.householdId, o.shopperId),
    active: o.active,
    items: o.items.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, category: i.category, budgetLabel: i.budgetLabel, estimatedCost: i.estimatedMinor !== undefined ? money(i.estimatedMinor, currency) : undefined })),
    estimatedTotal: money(o.items.reduce((n, i) => n + (i.estimatedMinor ?? 0), 0), currency),
    lastRunOn: o.lastRunOn,
    version: o.version,
  };
}
function nextAfter(date: string, every: RecurringEvery): string {
  if (every === "week") return addDays(date, 7);
  if (every === "two_weeks") return addDays(date, 14);
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString().slice(0, 10);
}
function orderOf(w: HouseholdWho, id: string): StoredOrder {
  const o = fullDb().orders.get(id);
  if (!o || o.householdId !== w.householdId) throw notFound();
  return o;
}

// ---- Nutrition and meal ideas -----------------------------------------------------------------------------------

function nutritionOf(w: HouseholdWho): NutritionPreference[] {
  const db = fullDb();
  return householdAdults(w.householdId).map((personId) => {
    const n = db.nutrition.get(`${w.householdId}~${personId}`);
    return { person: personRef(w.householdId, personId), diets: n?.diets ?? [], allergies: n?.allergies ?? [], dislikes: n?.dislikes ?? [], notes: n?.notes, version: n?.version ?? 0 };
  });
}

const DIET_EXCLUDES: Record<string, string[]> = { "dairy-free": ["dairy"], "low sugar": ["sugar"], vegetarian: ["meat", "fish", "shellfish"], vegan: ["meat", "fish", "shellfish", "dairy", "eggs"], pescatarian: ["meat"] };
const matches = (pref: string, tag: string) => {
  const p = pref.toLowerCase().trim();
  return p.length > 2 && (p.includes(tag) || tag.includes(p.replace(/s$/, "")));
};

function suggestionsFor(w: HouseholdWho, weekStart: string): { suggestions: MealSuggestion[]; budgetLeft?: number; pantry: number } {
  const prefs = nutritionOf(w);
  const db = hcDb();
  const pantry = [...db.inventory.values()].filter((i) => i.householdId === w.householdId && i.quantity > 0).map((i) => i.name.toLowerCase());
  const plan = mealPlanDto(w.householdId, weekStart);
  const report = full(w).permissions.includes("budgets.view") ? budgetReport(w, weekStart.slice(0, 7)) : undefined;
  const food = report?.budgets.find((b) => b.label === "Weekly groceries");
  let budgetLeft = food ? Math.max(0, food.budget.amountMinor - food.spent.amountMinor) : undefined;
  const blocked = (tags: string[], ingredientNames: string[]) => {
    const reasons: string[] = [];
    for (const p of prefs) {
      const first = p.person.name.split(" ")[0];
      for (const a of p.allergies) if (tags.some((t) => matches(a, t)) || ingredientNames.some((n) => matches(a, n))) return { ok: false as const };
      for (const d of p.dislikes) if (tags.some((t) => matches(d, t)) || ingredientNames.some((n) => matches(d, n))) return { ok: false as const };
      for (const diet of p.diets) if ((DIET_EXCLUDES[diet.toLowerCase()] ?? []).some((x) => tags.includes(x))) return { ok: false as const };
      if (p.allergies.length) reasons.push(`${first}: no ${p.allergies.join(", ").toLowerCase()}`);
      else if (p.diets.length) reasons.push(`${first}: ${p.diets.join(", ").toLowerCase()}`);
    }
    return { ok: true as const, reasons };
  };
  const out: MealSuggestion[] = [];
  const used = new Set<string>();
  for (let i = 0; i < 7 && out.length < 5; i++) {
    const date = addDays(weekStart, i);
    if (date < w.today) continue;
    for (const meal of ["dinner", "lunch"] as const) {
      if (out.length >= 5) break;
      if (plan.entries.some((e) => e.date === date && e.meal === meal && e.title)) continue;
      const ranked = mealIdeas
        .filter((m) => m.meal === meal && !used.has(m.key))
        .map((m) => {
          const names = m.ingredients.map((x) => x.name.toLowerCase());
          const fromPantry = m.ingredients.filter((x) => pantry.includes(x.name.toLowerCase())).map((x) => x.name);
          return { m, names, fromPantry, check: blocked(m.contains, names) };
        })
        .filter((x) => x.check.ok && (budgetLeft === undefined || x.m.costMinor <= budgetLeft))
        .sort((a, b) => b.fromPantry.length - a.fromPantry.length || a.m.costMinor - b.m.costMinor);
      const pick = ranked[0];
      if (!pick || !pick.check.ok) continue;
      used.add(pick.m.key);
      if (budgetLeft !== undefined) budgetLeft -= pick.m.costMinor;
      const why = [pick.fromPantry.length ? `Uses ${pick.fromPantry.join(" and ").toLowerCase()} from your pantry` : "Fresh ingredients only", `about ${(pick.m.costMinor / 100).toFixed(0)} ${w.currency}`].join(", ");
      out.push({
        id: `sg~${weekStart}~${date}~${meal}~${pick.m.key}`,
        date,
        meal,
        title: pick.m.title,
        servings: Math.max(2, householdAdults(w.householdId).length),
        reason: `${why}.`,
        ingredients: pick.m.ingredients.map((x) => ({ ...x })),
        fromPantry: pick.fromPantry,
        estimatedCost: money(pick.m.costMinor, w.currency),
        respects: pick.check.reasons.slice(0, 3),
      });
    }
  }
  return { suggestions: out, budgetLeft, pantry: pantry.length };
}

// ---- Timesheets and leave balances ------------------------------------------------------------------------------

const span = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);

function leaveDays(l: StoredLeave, year: number): number {
  const s = hcDb().staff.get(l.staffId);
  let n = 0;
  for (let d = l.startDate; d <= l.endDate; d = addDays(d, 1)) {
    if (Number(d.slice(0, 4)) !== year) continue;
    const wd = WEEKDAYS[(new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7]!;
    // Count working days only; someone with no fixed schedule counts every day.
    if (s?.schedule.length && !s.schedule.some((x) => x.weekday === wd)) continue;
    n += l.partOfDay === "full" ? 1 : 0.5;
  }
  return n;
}

export const hcFullMock: Pick<
  HomeConnectApi,
  | "hcGroceryBudgets"
  | "hcSetGroceryBudget"
  | "hcSetInventoryLowAt"
  | "hcRecurringOrders"
  | "hcSaveRecurringOrder"
  | "hcSetRecurringOrderActive"
  | "hcRunRecurringOrder"
  | "hcNutrition"
  | "hcSaveNutrition"
  | "hcMealSuggestions"
  | "hcAcceptMealSuggestion"
  | "hcTimesheet"
  | "hcLeaveBalances"
  | "hcRecordLeave"
> = {
  // ---- Budgets ----
  async hcGroceryBudgets(session, campId, month) {
    await delay();
    const w = householdWho(session, campId);
    needPerm(w, "budgets.view", "Your family role doesn't include budgets.");
    if (!/^\d{4}-\d{2}$/.test(month)) throw bad("month", "Choose a month.");
    return budgetReport(w, month);
  },

  async hcSetGroceryBudget(session, campId, label, amountMinor) {
    await delay();
    const w = householdWho(session, campId);
    needPerm(w, "budgets.view", "Your family role doesn't include budgets.");
    needManager(w, "set budgets");
    const name = label.trim();
    if (!name || name.length > 40) throw bad("label", "Enter a budget name of up to 40 characters.");
    if (!Number.isInteger(amountMinor) || amountMinor < 0 || amountMinor > 100_000_000) throw bad("amountMinor", "Enter an amount of zero or more.");
    const key = `${w.householdId}~${name}`;
    if (amountMinor === 0) fullDb().budgets.delete(key);
    else fullDb().budgets.set(key, amountMinor);
    return budgetReport(w, w.today.slice(0, 7));
  },

  async hcSetInventoryLowAt(session, campId, itemId, lowAt, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    needManager(w, "change the pantry");
    const e = hcDb().inventory.get(itemId);
    if (!e || e.householdId !== w.householdId) throw notFound();
    const { householdId: _h, ...current } = e;
    void _h;
    if (e.version !== ifMatch) throw stale(current, "This pantry item");
    if (lowAt !== null && (!(lowAt >= 0) || lowAt > 9999)) throw bad("lowAt", "Enter a level between 0 and 9,999.");
    e.lowAt = lowAt ?? undefined;
    e.version += 1;
    const { householdId: _x, ...out } = e;
    void _x;
    return out;
  },

  // ---- Recurring orders ----
  async hcRecurringOrders(session, campId) {
    await delay();
    const w = householdWho(session, campId);
    full(w);
    return { items: [...fullDb().orders.values()].filter((o) => o.householdId === w.householdId).sort((a, b) => Number(b.active) - Number(a.active) || a.nextDate.localeCompare(b.nextDate)).map(orderDto) };
  },

  async hcSaveRecurringOrder(session, campId, orderId, input, ifMatch, key) {
    await delay();
    const w = householdWho(session, campId);
    needManager(w, "set up recurring orders");
    const errs: { field: string; code: string; message: string }[] = [];
    if (!input.title.trim() || input.title.length > 60) errs.push({ field: "title", code: "required", message: "Enter a name of up to 60 characters." });
    if (!["week", "two_weeks", "month"].includes(input.every)) errs.push({ field: "every", code: "required", message: "Choose how often." });
    if (input.every !== "month" && (!input.weekday || !WEEKDAYS.includes(input.weekday))) errs.push({ field: "weekday", code: "required", message: "Choose the day." });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.nextDate) || input.nextDate < w.today) errs.push({ field: "nextDate", code: "range", message: "Choose today or a later date." });
    if (!staffRecordFor(w.householdId, input.shopperId) && !householdAdults(w.householdId).includes(input.shopperId)) errs.push({ field: "shopperId", code: "invalid", message: "Choose who shops." });
    if (!input.items.length) errs.push({ field: "items", code: "required", message: "Add at least one item." });
    input.items.forEach((i, n) => {
      if (!i.name.trim() || i.name.length > 80) errs.push({ field: `items.${n}.name`, code: "required", message: "Enter the item name." });
      if (!(i.quantity > 0) || i.quantity > 9999) errs.push({ field: `items.${n}.quantity`, code: "min", message: "Enter a quantity above zero." });
      if (!UNITS.includes(i.unit)) errs.push({ field: `items.${n}.unit`, code: "required", message: "Choose a unit." });
      if (!CATEGORIES.includes(i.category)) errs.push({ field: `items.${n}.category`, code: "required", message: "Choose a category." });
    });
    if (errs.length) throw validation(errs);
    return once(key, () => {
      const db = fullDb();
      const fields = {
        title: input.title.trim(),
        store: input.store?.trim() || undefined,
        every: input.every,
        weekday: input.every === "month" ? undefined : input.weekday,
        nextDate: input.nextDate,
        shopperId: input.shopperId,
        items: input.items.map((i) => ({ name: i.name.trim(), quantity: i.quantity, unit: i.unit, category: i.category, budgetLabel: i.budgetLabel?.trim() || undefined, estimatedMinor: i.estimatedMinor })),
      };
      if (orderId) {
        const o = orderOf(w, orderId);
        if (o.version !== ifMatch) throw stale(orderDto(o), "This recurring order");
        Object.assign(o, fields, { version: o.version + 1 });
        return orderDto(o);
      }
      const o: StoredOrder = { id: nextId("ro"), householdId: w.householdId, active: true, ...fields, version: 1 };
      db.orders.set(o.id, o);
      return orderDto(o);
    });
  },

  async hcSetRecurringOrderActive(session, campId, orderId, active, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    needManager(w, "pause recurring orders");
    const o = orderOf(w, orderId);
    if (o.version !== ifMatch) throw stale(orderDto(o), "This recurring order");
    o.active = active;
    if (active && o.nextDate < w.today) o.nextDate = w.today;
    o.version += 1;
    return orderDto(o);
  },

  async hcRunRecurringOrder(session, campId, orderId, key) {
    await delay();
    const w = householdWho(session, campId);
    needManager(w, "order groceries");
    return once(key, () => {
      const o = orderOf(w, orderId);
      if (!o.active) throw problem(409, "paused", "Order paused", "Resume this order before adding it to the list.");
      const db = hcDb();
      let added = 0;
      const ids: string[] = [];
      for (const i of o.items) {
        if (openDuplicate(w.householdId, i.name)) continue;
        const g: StoredGrocery = {
          id: nextId("gi"),
          householdId: w.householdId,
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          store: o.store,
          category: i.category,
          priority: "normal",
          budgetLabel: i.budgetLabel,
          estimatedCost: i.estimatedMinor !== undefined ? money(i.estimatedMinor, w.currency) : undefined,
          note: `From the recurring order “${o.title}”`,
          status: "approved",
          requestedById: w.personId,
          requestedAt: nowIso(),
          reviewedById: w.personId,
          version: 1,
        };
        db.groceries.set(g.id, g);
        ids.push(g.id);
        added++;
      }
      o.lastRunOn = w.today;
      let next = o.nextDate;
      while (next <= w.today) next = nextAfter(next, o.every);
      o.nextDate = next;
      o.version += 1;
      if (ids.length) emitHc(campId, w.householdId, "grocery.item.updated", { itemIds: ids, staffIds: [] });
      return { order: orderDto(o), added };
    });
  },

  // ---- Nutrition and AI meals ----
  async hcNutrition(session, campId) {
    await delay();
    const w = householdWho(session, campId);
    full(w);
    return { items: nutritionOf(w) };
  },

  async hcSaveNutrition(session, campId, personId, input, ifMatch) {
    await delay();
    const w = householdWho(session, campId);
    full(w);
    if (!householdAdults(w.householdId).includes(personId)) throw notFound();
    if (personId !== w.personId && !w.manager) throw forbidden("You can change your own preferences. Ask someone who manages the household to change others'.");
    const db = fullDb();
    const k = `${w.householdId}~${personId}`;
    const cur = db.nutrition.get(k);
    if ((cur?.version ?? 0) !== ifMatch) throw stale(nutritionOf(w).find((n) => n.person.id === personId), "These preferences");
    const clean = (xs: string[], field: string) => {
      const out = [...new Set(xs.map((x) => x.trim()).filter(Boolean))];
      if (out.length > 12 || out.some((x) => x.length > 40)) throw bad(field, "Use up to 12 entries of 40 characters.");
      return out;
    };
    if ((input.notes ?? "").length > 300) throw bad("notes", "Keep notes under 300 characters.");
    db.nutrition.set(k, { householdId: w.householdId, personId, diets: clean(input.diets, "diets"), allergies: clean(input.allergies, "allergies"), dislikes: clean(input.dislikes, "dislikes"), notes: input.notes?.trim() || undefined, version: (cur?.version ?? 0) + 1 });
    return nutritionOf(w).find((n) => n.person.id === personId)!;
  },

  async hcMealSuggestions(session, campId, weekStart) {
    await delay();
    const w = householdWho(session, campId);
    full(w);
    if (!w.premium) throw problem(423, "plan_locked", "Not in your plan", "AI meal planning is part of the Family and Estate plans.", { feature: "hc.ai" } as never);
    checkWeekStart(weekStart);
    const r = suggestionsFor(w, weekStart);
    return { weekStart, suggestions: r.suggestions, budgetLeft: r.budgetLeft !== undefined ? money(r.budgetLeft, w.currency) : undefined, basedOn: { people: householdAdults(w.householdId).length, pantryItems: r.pantry } };
  },

  async hcAcceptMealSuggestion(session, campId, weekStart, input, key) {
    await delay();
    const w = householdWho(session, campId);
    full(w);
    if (!w.premium) throw problem(423, "plan_locked", "Not in your plan", "AI meal planning is part of the Family and Estate plans.", { feature: "hc.ai" } as never);
    checkWeekStart(weekStart);
    const errs: { field: string; code: string; message: string }[] = [];
    if (input.date < weekStart || input.date > addDays(weekStart, 6)) errs.push({ field: "date", code: "range", message: "Keep the meal inside this week." });
    if (!input.title.trim() || input.title.length > 80) errs.push({ field: "title", code: "required", message: "Enter the dish name (up to 80 characters)." });
    if (!(input.servings >= 1 && input.servings <= 50)) errs.push({ field: "servings", code: "range", message: "Enter between 1 and 50 servings." });
    input.ingredients.forEach((i: Ingredient, n) => {
      if (!i.name.trim()) errs.push({ field: `ingredients.${n}.name`, code: "required", message: "Enter the ingredient." });
      if (!(i.quantity > 0)) errs.push({ field: `ingredients.${n}.quantity`, code: "min", message: "Enter a quantity above zero." });
    });
    if (errs.length) throw validation(errs);
    return once(key, () => {
      const db = hcDb();
      const k = `${w.householdId}~${weekStart}`;
      const plan = db.meals.get(k) ?? { householdId: w.householdId, weekStart, entries: [], version: 0 };
      if (plan.entries.some((e) => e.date === input.date && e.meal === input.meal && e.title))
        throw problem(409, "slot_taken", "Already planned", "Something is already planned for that meal. Choose another day or edit the plan.");
      const entry = { id: nextId("me"), date: input.date, meal: input.meal, title: input.title.trim(), servings: input.servings, notes: "Suggested by AI, accepted by " + w.name.split(" ")[0], groceryRequested: false, ingredients: input.ingredients.map((i) => ({ ...i, name: i.name.trim() })) };
      plan.entries = [...plan.entries.filter((e) => !(e.date === input.date && e.meal === input.meal)), entry];
      plan.updatedBy = w.name;
      plan.updatedAt = nowIso();
      plan.version += 1;
      db.meals.set(k, plan);
      let groceryItems = 0;
      if (input.addToGroceries) {
        const pantry = [...db.inventory.values()].filter((i) => i.householdId === w.householdId && i.quantity > 0 && (i.lowAt === undefined || i.quantity > i.lowAt)).map((i) => i.name.toLowerCase());
        for (const i of entry.ingredients) {
          if (pantry.includes(i.name.toLowerCase()) || openDuplicate(w.householdId, i.name)) continue;
          const g: StoredGrocery = {
            id: nextId("gi"),
            householdId: w.householdId,
            name: i.name,
            quantity: i.quantity,
            unit: i.unit,
            category: i.category,
            priority: "normal",
            budgetLabel: "Weekly groceries",
            mealEntry: { weekStart, date: entry.date, meal: entry.meal, title: entry.title },
            status: w.manager ? "approved" : "requested",
            requestedById: w.personId,
            requestedAt: nowIso(),
            reviewedById: w.manager ? w.personId : undefined,
            version: 1,
          };
          db.groceries.set(g.id, g);
          groceryItems++;
        }
        entry.groceryRequested = groceryItems > 0;
        if (groceryItems) emitHc(campId, w.householdId, "grocery.item.updated", { itemIds: [], staffIds: [] });
      }
      return { plan: mealPlanDto(w.householdId, weekStart), groceryItems };
    });
  },

  // ---- Timesheets, balances and recorded leave ----
  async hcTimesheet(session, campId, query) {
    await delay();
    const w = householdWho(session, campId);
    needManager(w, "see timesheets");
    const days = span(query.from, query.to);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(query.from) || !/^\d{4}-\d{2}-\d{2}$/.test(query.to) || days < 0 || days > 62) throw bad("range", "Choose a range of up to 62 days.");
    const recs = attendanceRows(w, query.from, query.to, query.staffId).map((a) => ({ a, dto: attendanceDto(a) }));
    const byStaff = new Map<string, TimesheetRow>();
    for (const { a, dto } of recs.sort((x, y) => x.a.date.localeCompare(y.a.date))) {
      const row = byStaff.get(a.staffId) ?? { staff: dto.staff, days: [], scheduledMinutes: 0, workedMinutes: 0, lateDays: 0, absentDays: 0, leaveDays: 0 };
      const scheduled = dto.scheduled ? minutes(dto.scheduled.end) - minutes(dto.scheduled.start) : 0;
      const worked = dto.checkInAt && dto.checkOutAt ? Math.max(0, Math.round((new Date(dto.checkOutAt).getTime() - new Date(dto.checkInAt).getTime()) / 60_000)) : 0;
      const late = Boolean(dto.scheduled && dto.checkInAt && minutesInZone(dto.checkInAt, w.tz) > minutes(dto.scheduled.start) + 10);
      row.days.push({ date: a.date, scheduledMinutes: scheduled, workedMinutes: worked, checkInAt: dto.checkInAt, checkOutAt: dto.checkOutAt, status: dto.status, late });
      row.scheduledMinutes += dto.status === "on_leave" ? 0 : scheduled;
      row.workedMinutes += worked;
      if (late) row.lateDays++;
      if (dto.status === "on_leave") row.leaveDays++;
      if (dto.status === "not_checked_in" && a.date < w.today) row.absentDays++;
      byStaff.set(a.staffId, row);
    }
    return { from: query.from, to: query.to, rows: [...byStaff.values()].sort((a, b) => a.staff.name.localeCompare(b.staff.name)) };
  },

  async hcLeaveBalances(session, campId, year) {
    await delay();
    const w = householdWho(session, campId);
    needManager(w, "see leave balances");
    if (!Number.isInteger(year) || year < 2000 || year > 2100) throw bad("year", "Choose a year.");
    const db = hcDb();
    const items: LeaveBalance[] = [...db.staff.values()]
      .filter((s) => s.householdId === w.householdId && s.status !== "invited" && (!s.employment.endDate || s.employment.endDate.slice(0, 4) >= String(year)))
      .map((s) => {
        const a = leaveAllowances.find((x) => x.staffId === s.id) ?? { annual: s.employment.employmentType === "full_time" || s.employment.employmentType === "live_in" ? 15 : s.employment.employmentType === "part_time" ? 10 : 0, sick: s.employment.employmentType === "occasional" ? 0 : 5, carriedOver: 0 };
        const mine = [...db.leave.values()].filter((l) => l.staffId === s.id);
        const sum = (type: string, status: string) => mine.filter((l) => l.type === type && l.status === status).reduce((n, l) => n + leaveDays(l, year), 0);
        const carried = a.carriedOver ?? 0;
        const annualTaken = sum("annual", "approved");
        const annualPending = sum("annual", "pending");
        const sickTaken = sum("sick", "approved");
        return {
          staff: personRef(w.householdId, s.personId ?? s.id),
          year,
          annual: { allowance: a.annual, carriedOver: carried, taken: annualTaken, pending: annualPending, remaining: a.annual + carried - annualTaken },
          sick: { allowance: a.sick, taken: sickTaken, remaining: a.sick - sickTaken },
          unpaidTaken: sum("unpaid", "approved"),
        };
      })
      .sort((a, b) => a.staff.name.localeCompare(b.staff.name));
    return { items };
  },

  async hcRecordLeave(session, campId, input, key) {
    await delay();
    const w = householdWho(session, campId);
    needManager(w, "record leave");
    const s = staffRecordFor(w.householdId, input.staffId);
    if (!s) throw notFound();
    const errs: { field: string; code: string; message: string }[] = [];
    if (s.status === "ended" || (s.employment.endDate && s.employment.endDate <= w.today)) errs.push({ field: "staffId", code: "inactive", message: `${s.name} no longer works for your household.` });
    if (!["annual", "sick", "unpaid", "other"].includes(input.type)) errs.push({ field: "type", code: "required", message: "Choose the type of leave." });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) errs.push({ field: "startDate", code: "required", message: "Choose the first day." });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.endDate) || input.endDate < input.startDate) errs.push({ field: "endDate", code: "range", message: "The last day can't be before the first." });
    else if (span(input.startDate, input.endDate) > 60) errs.push({ field: "endDate", code: "range", message: "Record up to 60 days at a time." });
    if (input.partOfDay !== "full" && input.startDate !== input.endDate) errs.push({ field: "partOfDay", code: "invalid", message: "Half days are for a single day." });
    if ((input.reason ?? "").length > 300) errs.push({ field: "reason", code: "length", message: "Keep the reason under 300 characters." });
    const overlap = [...hcDb().leave.values()].find((l) => l.staffId === s.id && (l.status === "pending" || l.status === "approved") && l.startDate <= input.endDate && l.endDate >= input.startDate);
    if (overlap) errs.push({ field: "startDate", code: "overlap", message: `${s.name.split(" ")[0]} already has leave on some of these days.` });
    if (errs.length) throw validation(errs);
    return once(key, () => {
      const l: StoredLeave = { id: nextId("lv"), staffId: s.id, householdId: w.householdId, type: input.type, startDate: input.startDate, endDate: input.endDate, partOfDay: input.partOfDay, reason: input.reason?.trim() || undefined, status: "pending", createdAt: nowIso(), version: 1 };
      hcDb().leave.set(l.id, l);
      s.history.unshift({ id: nextId("aud"), at: nowIso(), actor: w.name, action: "Leave recorded", detail: `${input.type} leave, ${input.startDate} to ${input.endDate}` });
      emitHc(campId, w.householdId, "leave.updated", { leaveId: l.id, status: "pending", staffIds: [s.personId ?? s.id] });
      return leaveDto(l);
    });
  },
};
