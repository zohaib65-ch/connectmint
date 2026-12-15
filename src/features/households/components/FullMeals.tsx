"use client";

// M3 Batch 2 meals for a standalone household, beside the shared weekly meal planner: AI meal ideas built from the
// family's nutrition preferences, the pantry and the grocery budget (a person accepts or edits each one; nothing is
// saved until they do), and nutrition preferences per family member (diets, allergies, dislikes).

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckIcon, PencilIcon, PlusIcon, SaladIcon, SparklesIcon, Trash2Icon, XIcon } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable } from "@/components/shared/data/DataTable";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useOnline } from "@/hooks/use-online";
import type { GroceryCategory, GroceryUnit, MealSuggestion, MealSuggestionSet, MealType, NutritionPreference } from "@/lib/api/domains/home-connect/types";
import { acceptMealSuggestionAction, saveNutritionAction } from "@/features/home-connect/actions";
import { newKey, useHcAction } from "@/features/home-connect/components/HcClient";
import { categoryLabel, fmtDate, fmtMoney, mealLabel, unitLabel } from "@/features/home-connect/labels";

type Ctx = { campId: string; manager: boolean; viewerId: string };

// ---- AI meal ideas ----------------------------------------------------------------------------------------------

export function MealIdeas({ ctx, set }: { ctx: Ctx; set: MealSuggestionSet }) {
  const online = useOnline();
  const [hidden, setHidden] = useState<string[]>([]);
  const [accepting, setAccepting] = useState<MealSuggestion | null>(null);
  const shown = set.suggestions.filter((s) => !hidden.includes(s.id));
  return (
    <section aria-labelledby="ai-ideas" className="grid gap-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="ai-ideas" className="flex items-center gap-2 text-lg font-semibold">
            <SparklesIcon aria-hidden className="size-4 text-primary" />
            Meal ideas for this week
          </h2>
          <p className="text-sm text-muted-foreground">
            Suggested from {set.basedOn.people} people’s preferences and {set.basedOn.pantryItems} pantry items
            {set.budgetLeft ? `, keeping within ${fmtMoney(set.budgetLeft)} left in Weekly groceries` : ""}. Nothing is added until you accept it.
          </p>
        </div>
      </div>
      {shown.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((s) => (
            <Card key={s.id} className="shadow-none">
              <CardHeader>
                <CardDescription>
                  {fmtDate(s.date, "weekday")} · {mealLabel[s.meal]}
                </CardDescription>
                <CardTitle className="text-base">{s.title}</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 text-sm">
                <p>{s.reason}</p>
                {s.respects.length ? (
                  <ul className="flex flex-wrap gap-1" aria-label="Preferences it respects">
                    {s.respects.map((r) => (
                      <li key={r}>
                        <Badge variant="outline">{r}</Badge>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="text-muted-foreground">{s.ingredients.map((i) => i.name).join(", ")}</p>
              </CardContent>
              <CardFooter className="flex flex-wrap gap-2">
                <Button className="min-h-11" disabled={!online} onClick={() => setAccepting(s)}>
                  <CheckIcon aria-hidden /> Review and add
                </Button>
                <Button variant="ghost" className="min-h-11" onClick={() => setHidden((h) => [...h, s.id])}>
                  <XIcon aria-hidden /> Not this one
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={SparklesIcon}
          title={set.suggestions.length ? "No more ideas for now" : "This week is planned"}
          description={set.suggestions.length ? "Come back tomorrow, or plan the rest of the week yourself." : "Every lunch and dinner from today has a meal. Clear one to get an idea for it."}
        />
      )}
      {accepting ? <AcceptDialog ctx={ctx} weekStart={set.weekStart} suggestion={accepting} onClose={() => setAccepting(null)} onDone={() => setHidden((h) => [...h, accepting.id])} /> : null}
    </section>
  );
}

const UNITS = Object.keys(unitLabel) as GroceryUnit[];
const CATEGORIES = Object.keys(categoryLabel) as GroceryCategory[];
const acceptSchema = z.object({
  title: z.string().trim().min(1, "Enter the dish.").max(80),
  servings: z.string().refine((v) => Number.isInteger(Number(v)) && Number(v) >= 1 && Number(v) <= 50, "Enter 1 to 50."),
  meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  addToGroceries: z.boolean(),
  ingredients: z.array(
    z.object({
      name: z.string().trim().min(1, "Enter the ingredient.").max(80),
      quantity: z.string().refine((v) => Number(v) > 0 && Number(v) <= 9999, "Enter a quantity."),
      unit: z.enum(UNITS as [GroceryUnit, ...GroceryUnit[]]),
      category: z.enum(CATEGORIES as [GroceryCategory, ...GroceryCategory[]]),
    }),
  ),
});

function AcceptDialog({ ctx, weekStart, suggestion, onClose, onDone }: { ctx: Ctx; weekStart: string; suggestion: MealSuggestion; onClose: () => void; onDone: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof acceptSchema>>({
    resolver: zodResolver(acceptSchema),
    defaultValues: {
      title: suggestion.title,
      servings: String(suggestion.servings),
      meal: suggestion.meal,
      addToGroceries: true,
      ingredients: suggestion.ingredients.map((i) => ({ name: i.name, quantity: String(i.quantity), unit: i.unit, category: i.category })),
    },
  });
  const lines = useFieldArray({ control: form.control, name: "ingredients" });
  const save = form.handleSubmit(async (v) => {
    const r = await exec(
      "accept",
      () =>
        acceptMealSuggestionAction({
          campId: ctx.campId,
          key,
          weekStart,
          suggestion: {
            suggestionId: suggestion.id,
            date: suggestion.date,
            meal: v.meal as MealType,
            title: v.title,
            servings: Number(v.servings),
            ingredients: v.ingredients.map((i) => ({ ...i, quantity: Number(i.quantity) })),
            addToGroceries: v.addToGroceries,
          },
        }),
      {
        success: (d: { groceryItems: number }) => (d.groceryItems ? `Added to the plan. ${d.groceryItems} ${d.groceryItems === 1 ? "ingredient" : "ingredients"} added to groceries.` : "Added to the meal plan"),
        onProblem: (p) => {
          for (const e of p.errors ?? []) {
            const f = e.field.replace(/^suggestion\./, "");
            if (f === "title" || f === "servings") form.setError(f, { message: e.message });
          }
          return Boolean(p.errors?.length);
        },
      },
    );
    if (r.ok) {
      onDone();
      onClose();
    }
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add this meal"
      description={`${fmtDate(suggestion.date, "weekday")}. Change anything before you add it.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hh-accept" pending={busy === "accept"} className="min-h-11">
            Add to meal plan
          </SubmitButton>
        </>
      }
    >
      <form id="hh-accept" noValidate onSubmit={save} className="grid gap-4 py-2">
        <TextField control={form.control} name="title" label="Dish" />
        <div className="grid grid-cols-2 gap-3">
          <SelectField control={form.control} name="meal" label="Meal" options={(["breakfast", "lunch", "dinner", "snack"] as const).map((m) => ({ value: m, label: mealLabel[m] }))} />
          <TextField control={form.control} name="servings" label="Servings" inputMode="numeric" />
        </div>
        <fieldset className="grid gap-3">
          <legend className="mb-1 text-sm font-medium">Ingredients</legend>
          {lines.fields.map((f, i) => (
            <div key={f.id} className="grid gap-3 rounded-card border p-3 sm:grid-cols-[1fr_6rem_7rem_auto] sm:items-end">
              <TextField control={form.control} name={`ingredients.${i}.name`} label="Ingredient" />
              <TextField control={form.control} name={`ingredients.${i}.quantity`} label="Quantity" inputMode="decimal" />
              <SelectField control={form.control} name={`ingredients.${i}.unit`} label="Unit" options={UNITS.map((u) => ({ value: u, label: unitLabel[u] }))} />
              <Button type="button" variant="ghost" size="icon" className="size-11" onClick={() => lines.remove(i)} aria-label={`Remove ${form.getValues(`ingredients.${i}.name`) || "ingredient"}`}>
                <Trash2Icon aria-hidden />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" className="min-h-11 w-fit" onClick={() => lines.append({ name: "", quantity: "1", unit: "each", category: "pantry" })}>
            <PlusIcon aria-hidden /> Add ingredient
          </Button>
        </fieldset>
        <SwitchField control={form.control} name="addToGroceries" label="Add missing ingredients to groceries" description="Anything already in the pantry or on the list is skipped." />
      </form>
    </ResponsiveDialog>
  );
}

// ---- Nutrition preferences --------------------------------------------------------------------------------------

const join = (xs: string[]) => (xs.length ? xs.join(", ") : "None");

export function NutritionPanel({ ctx, items }: { ctx: Ctx; items: NutritionPreference[] }) {
  const online = useOnline();
  const [editing, setEditing] = useState<NutritionPreference | null>(null);
  return (
    <div className="grid gap-3">
      <p className="max-w-prose text-sm text-muted-foreground">Meal ideas never include anyone’s allergies or dislikes, and follow their diets. Everyone can change their own; people who manage the household can change anyone’s.</p>
      <DataTable
        rows={items}
        getRowId={(n) => n.person.id}
        empty={<EmptyState icon={SaladIcon} title="No family members yet" description="Add family members in Family, then set their preferences here." className="border-0" />}
        columns={[
          { id: "name", header: "Person", cell: (n) => <span className="font-medium">{n.person.name}</span> },
          { id: "diets", header: "Diets", cell: (n) => join(n.diets) },
          { id: "allergies", header: "Allergies", cell: (n) => (n.allergies.length ? <span className="font-medium text-destructive">{n.allergies.join(", ")}</span> : "None") },
          { id: "dislikes", header: "Dislikes", cell: (n) => join(n.dislikes), hideOnMobile: true },
          { id: "notes", header: "Notes", cell: (n) => n.notes ?? "", hideOnMobile: true },
          {
            id: "act",
            header: <span className="sr-only">Actions</span>,
            align: "end",
            cell: (n) =>
              ctx.manager || n.person.id === ctx.viewerId ? (
                <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setEditing(n)} aria-label={`Edit ${n.person.name}'s preferences`}>
                  <PencilIcon aria-hidden /> Edit
                </Button>
              ) : null,
          },
        ]}
      />
      {editing ? <NutritionDialog ctx={ctx} pref={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

const list = z.string().max(500).refine((v) => v.split(",").filter((x) => x.trim()).length <= 12, "Use up to 12 entries.");
const nutritionSchema = z.object({ diets: list, allergies: list, dislikes: list, notes: z.string().max(300, "Keep notes under 300 characters.") });
const split = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean);

function NutritionDialog({ ctx, pref, onClose }: { ctx: Ctx; pref: NutritionPreference; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const form = useForm<z.infer<typeof nutritionSchema>>({
    resolver: zodResolver(nutritionSchema),
    defaultValues: { diets: pref.diets.join(", "), allergies: pref.allergies.join(", "), dislikes: pref.dislikes.join(", "), notes: pref.notes ?? "" },
  });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("nut", () => saveNutritionAction({ campId: ctx.campId, personId: pref.person.id, version: pref.version, diets: split(v.diets), allergies: split(v.allergies), dislikes: split(v.dislikes), notes: v.notes || undefined }), {
      success: "Preferences saved",
      onProblem: (p) => {
        for (const e of p.errors ?? []) if (["diets", "allergies", "dislikes", "notes"].includes(e.field)) form.setError(e.field as "diets", { message: e.message });
        return Boolean(p.errors?.length);
      },
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${pref.person.name}’s preferences`}
      description="Separate entries with commas."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hh-nut" pending={busy === "nut"} className="min-h-11">
            Save
          </SubmitButton>
        </>
      }
    >
      <form id="hh-nut" noValidate onSubmit={save} className="grid gap-4 py-2">
        <TextField control={form.control} name="diets" label="Diets" placeholder="For example, Vegetarian, Low sugar" />
        <TextField control={form.control} name="allergies" label="Allergies" placeholder="For example, Peanuts, Shellfish" description="Meals with these are never suggested." />
        <TextField control={form.control} name="dislikes" label="Dislikes" placeholder="For example, Mushrooms" />
        <TextareaField control={form.control} name="notes" label="Notes (optional)" rows={2} />
      </form>
    </ResponsiveDialog>
  );
}
