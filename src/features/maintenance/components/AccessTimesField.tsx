"use client";

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useFieldArray, useFormState, useWatch, type Control, type FieldValues } from "react-hook-form";
import { SelectField, SwitchField } from "@/components/forms/fields";
import { ToggleGroupField } from "@/components/forms/fields-choice";
import { Button } from "@/components/ui/button";
import { FieldError, FieldLegend, FieldSet } from "@/components/ui/field";
import type { AccessTimes, AccessWindow, Weekday } from "@/lib/api/domains/maintenance/types";
import type { Problem } from "@/lib/api/problem";
import { weekdays, windows } from "../labels";

type AccessShape = { anyTime: boolean; slots: { weekdays: string[]; window: string }[] };

/** AccessTimesField: "Any time" switch, then 1–7 weekday + window rows. */
export function AccessTimesField({ control }: { control: Control<AccessShape & FieldValues> }) {
  const anyTime = useWatch({ control, name: "anyTime" });
  const { fields, append, remove } = useFieldArray({ control, name: "slots" });
  const c = control as unknown as Control<FieldValues>;
  return (
    <div className="flex flex-col gap-4">
      <SwitchField name="anyTime" control={c} label="Any time" description="The crew can visit whenever suits them." />
      {anyTime ? null : (
        <FieldSet>
          <FieldLegend variant="label">Preferred access times</FieldLegend>
          {fields.map((f, i) => (
            <div key={f.id} className="flex flex-col gap-3 rounded-card border p-3">
              <ToggleGroupField
                name={`slots.${i}.weekdays`}
                control={c}
                label={`Days for time ${i + 1}`}
                multiple
                options={weekdays.map((d) => ({ value: d.value, label: d.label, ariaLabel: d.long }))}
              />
              <SelectField
                name={`slots.${i}.window`}
                control={c}
                label={`Time window ${i + 1}`}
                options={windows}
                placeholder="Choose a window"
              />
              {fields.length > 1 ? (
                <Button type="button" variant="ghost" className="h-11 self-start" onClick={() => remove(i)}>
                  <Trash2Icon aria-hidden />
                  Remove time {i + 1}
                </Button>
              ) : null}
            </div>
          ))}
          <SlotsError control={c} />
          {fields.length < 7 ? (
            <Button type="button" variant="outline" className="h-11 self-start" onClick={() => append({ weekdays: [], window: "" })}>
              <PlusIcon aria-hidden />
              Add another time
            </Button>
          ) : null}
        </FieldSet>
      )}
    </div>
  );
}

function SlotsError({ control }: { control: Control<FieldValues> }) {
  const { errors: all } = useFormState({ control, name: "slots" });
  const errors = all as { slots?: { message?: string; root?: { message?: string } } };
  const message = errors.slots?.message ?? errors.slots?.root?.message;
  return message ? <FieldError>{message}</FieldError> : null;
}

export function toAccessTimes(v: AccessShape): AccessTimes {
  return v.anyTime
    ? { anyTime: true, slots: [] }
    : { anyTime: false, slots: v.slots.map((s) => ({ weekdays: s.weekdays as Weekday[], window: s.window as AccessWindow })) };
}

/** Renames API field paths (accessTimes.slots.0.window, locationDetails…) onto form names before applyServerErrors. */
export function remapProblem(p: Problem, extra: Record<string, string> = {}): Problem {
  return {
    ...p,
    errors: p.errors?.map((e) => {
      let field = e.field.replace(/^accessTimes\.slots/, "slots").replace(/^accessTimes$/, "slots");
      if (extra[field]) field = extra[field]!;
      return { ...e, field };
    }),
  };
}
