"use client";

// HCL-08 Weekly meal plan: a week grid (phones get a day-by-day list), edit a meal with its ingredients, copy last
// week, and "Add ingredients to groceries". Staff with "See the meal plan" get it read-only.

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronLeftIcon, ChevronRightIcon, CopyIcon, PlusIcon, ShoppingCartIcon, Trash2Icon, UtensilsIcon } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useOnline } from "@/hooks/use-online";
import type { MealEntry, MealEntryInput, MealPlan, MealType } from "@/lib/api/domains/home-connect/types";
import { cn } from "@/lib/utils";
import { copyMealPlanAction, mealGroceriesAction, saveMealPlanAction } from "../actions";
import { addDays, CATEGORIES, categoryLabel, fmtDate, MEALS, mealLabel, UNITS, unitLabel, weekdayLong, weekdayOf, weekdayShort } from "../labels";
import { newKey, useHcAction } from "./HcClient";

type Ctx = { campId: string; weekBase: string; today: string; readOnly: boolean; groceriesHref?: string };

const toInput = (e: MealEntry): MealEntryInput => ({ date: e.date, meal: e.meal, title: e.title, servings: e.servings, notes: e.notes, ingredients: e.ingredients });

export function MealPlanScreen({ ctx, plan }: { ctx: Ctx; plan: MealPlan }) {
  const online = useOnline();
  const { exec, busy } = useHcAction();
  const ro = ctx.readOnly || !!plan.readOnly;
  const [edit, setEdit] = useState<{ date: string; meal: MealType; entry?: MealEntry } | null>(null);
  const [shop, setShop] = useState<MealEntry[] | null>(null);
  const days = Array.from({ length: 7 }, (_, i) => addDays(plan.weekStart, i));
  const entryAt = (d: string, m: MealType) => plan.entries.find((e) => e.date === d && e.meal === m && e.title);
  const withIngredients = plan.entries.filter((e) => e.ingredients?.length && !e.groceryRequested);
  const thisWeek = ctx.today >= plan.weekStart && ctx.today <= addDays(plan.weekStart, 6);

  const cell = (d: string, m: MealType) => {
    const e = entryAt(d, m);
    if (ro)
      return e ? (
        <div className="rounded-control border bg-card p-2 text-sm">
          <p className="font-medium">{e.title}</p>
          {e.servings ? <p className="text-xs text-muted-foreground">Serves {e.servings}</p> : null}
          {e.notes ? <p className="text-xs text-muted-foreground">{e.notes}</p> : null}
        </div>
      ) : (
        <p className="p-2 text-sm text-muted-foreground">—</p>
      );
    return (
      <Button
        type="button"
        variant="outline"
        disabled={!online}
        onClick={() => setEdit({ date: d, meal: m, entry: e })}
        className={cn("h-auto min-h-16 w-full flex-col items-start justify-start whitespace-normal p-2 text-left text-sm font-normal", e ? "bg-card" : "border-dashed text-muted-foreground")}
        aria-label={`${weekdayLong[weekdayOf(d)]} ${mealLabel[m]}: ${e?.title ?? "add a meal"}`}
      >
        {e ? (
          <>
            <span className="block font-medium text-foreground">{e.title}</span>
            {e.groceryRequested ? <span className="text-xs text-muted-foreground">Ingredients requested</span> : e.ingredients?.length ? <span className="text-xs text-muted-foreground">{e.ingredients.length} ingredients</span> : null}
          </>
        ) : (
          <span className="flex items-center gap-1">
            <PlusIcon aria-hidden className="size-3.5" /> Add
          </span>
        )}
      </Button>
    );
  };

  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing the meal plan as it was when you last loaded it. Changes need a connection." /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ButtonLink href={`${ctx.weekBase}${addDays(plan.weekStart, -7)}`} variant="outline" size="icon" className="size-11" aria-label="Previous week">
            <ChevronLeftIcon aria-hidden />
          </ButtonLink>
          <p className="font-medium">
            {fmtDate(plan.weekStart, "dayMonth")} to {fmtDate(addDays(plan.weekStart, 6), "dayMonth")}
            {thisWeek ? <span className="text-muted-foreground"> · this week</span> : null}
          </p>
          <ButtonLink href={`${ctx.weekBase}${addDays(plan.weekStart, 7)}`} variant="outline" size="icon" className="size-11" aria-label="Next week">
            <ChevronRightIcon aria-hidden />
          </ButtonLink>
        </div>
        {!ro ? (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              className="min-h-11"
              disabled={!online || busy !== null}
              onClick={() => void exec("copy", () => copyMealPlanAction({ campId: ctx.campId, key: newKey(), weekStart: plan.weekStart, sourceWeekStart: addDays(plan.weekStart, -7) }), { success: "Copied last week’s meals" })}
            >
              <CopyIcon aria-hidden /> Copy last week
            </Button>
            <Button className="min-h-11" disabled={!online || !withIngredients.length} title={!withIngredients.length ? "No meals with ingredients left to add." : undefined} onClick={() => setShop(withIngredients)}>
              <ShoppingCartIcon aria-hidden /> Add ingredients to groceries
            </Button>
          </div>
        ) : null}
      </div>
      {ro ? (
        <Alert>
          <AlertDescription>You can see the meal plan. Only household adults can change it.</AlertDescription>
        </Alert>
      ) : null}
      {plan.updatedBy && plan.updatedAt ? (
        <p className="text-sm text-muted-foreground">
          Last changed by {plan.updatedBy} on {fmtDate(plan.updatedAt.slice(0, 10), "dayMonth")}
        </p>
      ) : null}

      {ro && !plan.entries.some((e) => e.title) ? (
        <EmptyState icon={UtensilsIcon} title="No meals planned this week" description="When the household plans meals, they show here." />
      ) : (
        <>
          {/* Week grid (tablet and up) */}
          <div className="hidden overflow-x-auto md:block" role="grid" aria-label="Meal plan">
            <div className="grid min-w-[760px] grid-cols-[6rem_repeat(7,minmax(0,1fr))] gap-2" role="row">
              <span role="columnheader" />
              {days.map((d) => (
                <p key={d} role="columnheader" className={cn("text-center text-sm font-medium", d === ctx.today && "text-brand")}>
                  {weekdayShort[weekdayOf(d)]} {Number(d.slice(8))}
                </p>
              ))}
            </div>
            {MEALS.map((m) => (
              <div key={m} className="mt-2 grid min-w-[760px] grid-cols-[6rem_repeat(7,minmax(0,1fr))] gap-2" role="row">
                <p role="rowheader" className="pt-2 text-sm font-medium">
                  {mealLabel[m]}
                </p>
                {days.map((d) => (
                  <div key={d} role="gridcell">
                    {cell(d, m)}
                  </div>
                ))}
              </div>
            ))}
          </div>
          {/* Day by day (phones) */}
          <div className="grid gap-4 md:hidden">
            {days.map((d) => (
              <section key={d} aria-label={fmtDate(d, "long")}>
                <h3 className={cn("mb-2 text-sm font-semibold", d === ctx.today && "text-brand")}>
                  {fmtDate(d, "weekday")}
                  {d === ctx.today ? " · today" : ""}
                </h3>
                <div className="grid gap-2">
                  {MEALS.filter((m) => !ro || entryAt(d, m)).map((m) => (
                    <div key={m} className="grid grid-cols-[5.5rem_1fr] items-start gap-2">
                      <p className="pt-2 text-sm text-muted-foreground">{mealLabel[m]}</p>
                      {cell(d, m)}
                    </div>
                  ))}
                  {ro && !MEALS.some((m) => entryAt(d, m)) ? <p className="text-sm text-muted-foreground">No meals planned.</p> : null}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      {edit ? <MealDialog ctx={ctx} plan={plan} slot={edit} onClose={() => setEdit(null)} onShop={(e) => setShop([e])} /> : null}
      {shop ? <IngredientsDialog ctx={ctx} plan={plan} entries={shop} onClose={() => setShop(null)} /> : null}
    </div>
  );
}

const mealSchema = z.object({
  title: z.string().max(80),
  servings: z.string().refine((v) => v === "" || (Number(v) >= 1 && Number(v) <= 50), "Enter 1 to 50."),
  notes: z.string().max(300),
  ingredients: z.array(
    z.object({
      name: z.string().trim().min(1, "Name the ingredient.").max(80),
      quantity: z.string().refine((v) => Number(v) > 0, "Enter a quantity."),
      unit: z.enum(["each", "pack", "kg", "g", "l", "ml", "dozen", "bunch"]),
      category: z.enum(["produce", "dairy", "meat_fish", "bakery", "pantry", "frozen", "household", "personal_care", "other"]),
    }),
  ),
});
type MealValues = z.infer<typeof mealSchema>;

function MealDialog({ ctx, plan, slot, onClose, onShop }: { ctx: Ctx; plan: MealPlan; slot: { date: string; meal: MealType; entry?: MealEntry }; onClose: () => void; onShop: (e: MealEntry) => void }) {
  const { exec, busy } = useHcAction();
  const e = slot.entry;
  const form = useForm<MealValues>({
    resolver: zodResolver(mealSchema),
    defaultValues: {
      title: e?.title ?? "",
      servings: e?.servings ? String(e.servings) : "",
      notes: e?.notes ?? "",
      ingredients: e?.ingredients?.map((i) => ({ ...i, quantity: String(i.quantity) })) ?? [],
    },
  });
  const ing = useFieldArray({ control: form.control, name: "ingredients" });

  const persist = async (next: MealEntryInput | null) => {
    const others = plan.entries.filter((x) => !(x.date === slot.date && x.meal === slot.meal) && x.title).map(toInput);
    const entries = next ? [...others, next] : others;
    return exec("meal", () => saveMealPlanAction({ campId: ctx.campId, weekStart: plan.weekStart, version: plan.version || undefined, entries }), { success: next ? "Meal saved" : "Meal removed" });
  };
  const save = form.handleSubmit(async (v) => {
    if (!v.title.trim()) return form.setError("title", { message: "Name the dish, or remove the meal." });
    const r = await persist({
      date: slot.date,
      meal: slot.meal,
      title: v.title.trim(),
      servings: v.servings ? Number(v.servings) : undefined,
      notes: v.notes || undefined,
      ingredients: v.ingredients.length ? v.ingredients.map((i) => ({ ...i, quantity: Number(i.quantity) })) : undefined,
    });
    if (r.ok) onClose();
  });

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${weekdayLong[weekdayOf(slot.date)]} ${mealLabel[slot.meal].toLowerCase()}`}
      description={fmtDate(slot.date, "long")}
      footer={
        <>
          {e ? (
            <Button variant="ghost" className="mr-auto min-h-11 text-destructive" disabled={busy !== null} onClick={() => void persist(null).then((r) => r.ok && onClose())}>
              Remove
            </Button>
          ) : null}
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-meal" pending={busy === "meal"} className="min-h-11">
            Save meal
          </SubmitButton>
        </>
      }
    >
      <form id="hc-meal" noValidate onSubmit={save} className="grid gap-4 py-2">
        <TextField control={form.control} name="title" label="Dish" placeholder="For example, Chicken biryani" />
        <TextField control={form.control} name="servings" label="Servings (optional)" inputMode="numeric" placeholder="4" />
        <TextareaField control={form.control} name="notes" label="Notes (optional)" rows={2} placeholder="Less spicy for the children" />
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Ingredients (optional)</legend>
          {ing.fields.map((f, i) => (
            <div key={f.id} className="grid grid-cols-[1fr_5rem] gap-2 rounded-control border p-2 sm:grid-cols-[1fr_5rem_7rem_9rem_auto]">
              <Input aria-label={`Ingredient ${i + 1}`} placeholder="Ingredient" {...form.register(`ingredients.${i}.name`)} />
              <Input aria-label={`Quantity for ingredient ${i + 1}`} placeholder="Qty" inputMode="decimal" {...form.register(`ingredients.${i}.quantity`)} />
              <SelectField control={form.control} name={`ingredients.${i}.unit`} label="Unit" options={UNITS.map((u) => ({ value: u, label: unitLabel[u] }))} />
              <SelectField control={form.control} name={`ingredients.${i}.category`} label="Category" options={CATEGORIES.map((c) => ({ value: c, label: categoryLabel[c] }))} />
              <Button type="button" variant="ghost" size="icon" className="size-11 self-end" onClick={() => ing.remove(i)} aria-label={`Remove ingredient ${i + 1}`}>
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          ))}
          {form.formState.errors.ingredients ? <p className="text-sm text-destructive">Check each ingredient has a name and a quantity.</p> : null}
          <Button type="button" variant="outline" className="min-h-11 w-fit" onClick={() => ing.append({ name: "", quantity: "1", unit: "each", category: "produce" })}>
            <PlusIcon aria-hidden /> Add ingredient
          </Button>
        </fieldset>
        {e?.ingredients?.length && !e.groceryRequested ? (
          <Button type="button" variant="outline" className="min-h-11 w-fit" onClick={() => onShop(e)}>
            <ShoppingCartIcon aria-hidden /> Add these ingredients to groceries
          </Button>
        ) : null}
        {e?.groceryRequested ? (
          <Badge variant="secondary" className="w-fit">
            Ingredients already added to groceries
          </Badge>
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}

function IngredientsDialog({ ctx, plan, entries, onClose }: { ctx: Ctx; plan: MealPlan; entries: MealEntry[]; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const lines = entries.flatMap((e) => (e.ingredients ?? []).map((i, n) => ({ ...i, entryId: e.id, ref: `${e.id}~${n}`, dish: e.title ?? "" })));
  const [on, setOn] = useState<Set<string>>(new Set(lines.map((l) => l.ref)));
  const submit = async () => {
    const chosen = lines.filter((l) => on.has(l.ref)).map(({ name, quantity, unit, category, entryId }) => ({ name, quantity, unit, category, entryId }));
    const r = await exec("ing", () => mealGroceriesAction({ campId: ctx.campId, key, weekStart: plan.weekStart, lines: chosen }), {
      success: (d) => `${d.items.length} ${d.items.length === 1 ? "item" : "items"} added to groceries`,
    });
    if (r.ok) onClose();
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add ingredients to groceries"
      description="Untick anything you already have. Items go to the approved list, linked to the meal."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <Button className="min-h-11" disabled={!on.size || busy !== null} onClick={() => void submit()}>
            Add {on.size} {on.size === 1 ? "item" : "items"}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 py-2">
        {entries.map((e) => (
          <fieldset key={e.id} className="grid gap-1">
            <legend className="text-sm font-semibold">
              {e.title} · {fmtDate(e.date, "weekday")}
            </legend>
            {lines
              .filter((l) => l.entryId === e.id)
              .map((l) => (
                <label key={l.ref} className="flex min-h-11 items-center gap-3 text-sm">
                  <Checkbox
                    checked={on.has(l.ref)}
                    onCheckedChange={(v) =>
                      setOn((s) => {
                        const n = new Set(s);
                        if (v) n.add(l.ref);
                        else n.delete(l.ref);
                        return n;
                      })
                    }
                  />
                  {l.name} · {l.quantity} {unitLabel[l.unit]}
                </label>
              ))}
          </fieldset>
        ))}
        {ctx.groceriesHref ? (
          <ButtonLink href={ctx.groceriesHref} variant="link" className="h-auto w-fit p-0">
            Open the grocery list
          </ButtonLink>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
