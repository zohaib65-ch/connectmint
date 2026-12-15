"use client";

// Add task / Edit task (HCL-04 "Add task", HCL-05 "Edit"): title, assignee, recurrence with time zone, skipped dates,
// leave rule, verification and an optional checklist template. Editing asks "this one" or "this and future".

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { PersonField, RadioCardField, type PersonOption } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { ChecklistTemplate, HcPerson, TaskSeries } from "@/lib/api/domains/home-connect/types";
import { createTaskAction, updateTaskAction } from "../actions";
import { problemText } from "../labels";
import { newKey, useHcAction } from "./HcClient";
import { recurrenceDefaults, RecurrenceFields, recurrenceSchema, refineRecurrence, toRecurrence } from "./HcFormParts";

const schema = recurrenceSchema
  .extend({
    title: z.string().trim().min(1, "Enter a title.").max(120),
    details: z.string().max(1000),
    assigneeId: z.string().min(1, "Choose who does it."),
    requiresVerification: z.boolean(),
    templateId: z.string(),
    propertyId: z.string(),
    scope: z.enum(["this", "future"]),
  })
  .superRefine(refineRecurrence);
type Values = z.infer<typeof schema>;

export const assignablePeople = (people: HcPerson[]): PersonOption[] => people.filter((p) => p.status !== "ended" && p.status !== "invited").map((p) => ({ id: p.id, name: p.kind === "staff" ? `${p.name} (staff)` : p.name }));

export function TaskFormDialog({
  open,
  onOpenChange,
  campId,
  timeZone,
  today,
  people,
  templates,
  task,
  occurrenceId,
  defaultAssigneeId,
  properties,
  defaultPropertyId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  timeZone: string;
  today: string;
  people: HcPerson[];
  templates: ChecklistTemplate[];
  task?: TaskSeries;
  occurrenceId?: string;
  defaultAssigneeId?: string;
  /** M3: a household with properties picks which one the task is for. */
  properties?: { id: string; name: string }[];
  defaultPropertyId?: string;
}) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const [outside, setOutside] = useState<string | null>(null);
  const options = assignablePeople(people);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      ...recurrenceDefaults(today, task?.recurrence, task?.leaveRule),
      title: task?.title ?? "",
      details: task?.details ?? "",
      assigneeId: task?.assignee.id ?? defaultAssigneeId ?? "",
      requiresVerification: task?.requiresVerification ?? false,
      templateId: task?.checklistTemplateId ?? "",
      propertyId: task?.propertyId ?? defaultPropertyId ?? properties?.[0]?.id ?? "",
      scope: "future",
    },
  });

  const submit = (acknowledge: boolean) =>
    form.handleSubmit(async (v) => {
      const { recurrence, leaveRule } = toRecurrence(v);
      const body = {
        title: v.title,
        details: v.details || undefined,
        assigneeId: v.assigneeId,
        recurrence,
        leaveRule,
        requiresVerification: v.requiresVerification,
        checklistTemplateId: v.templateId || undefined,
        acknowledgeOutsideHours: acknowledge || undefined,
        propertyId: properties?.length ? v.propertyId || undefined : undefined,
      };
      const onProblem = (p: { code?: string; detail?: string; errors?: { field: string; message: string }[] }) => {
        if (p.code === "outside_working_hours") {
          setOutside(problemText(p));
          return true;
        }
        if (p.errors?.length) {
          for (const e of p.errors) {
            const field = e.field.replace(/^(task|patch)\./, "").replace(/^recurrence\./, "");
            const known: Record<string, keyof Values> = { propertyId: "propertyId", title: "title", assigneeId: "assigneeId", startDate: "startDate", endDate: "endDate", weekdays: "weekdays", interval: "interval", count: "count", skipDates: "skipDates" };
            if (known[field]) form.setError(known[field], { message: e.message });
          }
          return true;
        }
        return false;
      };
      const r = task
        ? await exec("save", () => updateTaskAction({ campId, taskId: task.id, version: task.version, patch: { ...body, scope: v.scope, occurrenceId: occurrenceId ?? "" } }), {
            success: v.scope === "this" ? "This occurrence was updated" : "Task updated from this date on",
            onProblem,
          })
        : await exec("save", () => createTaskAction({ campId, key, task: body }), { success: "Task added. The assignee has been notified.", onProblem });
      if (r.ok) {
        setOutside(null);
        onOpenChange(false);
        if (!task) form.reset();
      }
    });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={task ? "Edit task" : "Add task"}
      description={task ? "Changes apply from the date you choose. Past occurrences stay as they were." : "The assignee gets a notification and sees it in their workspace."}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton form="hc-task-form" pending={busy === "save"} className="min-h-11">
            {task ? "Save changes" : "Add task"}
          </SubmitButton>
        </>
      }
    >
      <form id="hc-task-form" noValidate onSubmit={submit(false)} className="grid gap-5 py-2">
        {outside ? (
          <Alert>
            <AlertTitle>Outside working hours</AlertTitle>
            <AlertDescription className="grid gap-3">
              <p>{outside}</p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" className="min-h-11" onClick={() => void submit(true)()} disabled={busy === "save"}>
                  Save anyway
                </Button>
                <Button type="button" variant="outline" className="min-h-11" onClick={() => setOutside(null)}>
                  Change the time
                </Button>
              </div>
            </AlertDescription>
          </Alert>
        ) : null}
        {task ? (
          <RadioCardField
            control={form.control}
            name="scope"
            label="Apply to"
            options={[
              { value: "this", title: "This occurrence only", description: "Other dates keep the current settings." },
              { value: "future", title: "This and future occurrences", description: "Earlier occurrences and their history don’t change." },
            ]}
          />
        ) : null}
        <TextField control={form.control} name="title" label="Task" placeholder="For example, Water the garden" />
        <PersonField control={form.control} name="assigneeId" label="Assigned to" people={options} />
        {properties && properties.length > 1 ? <SelectField control={form.control} name="propertyId" label="Property" options={properties.map((p) => ({ value: p.id, label: p.name }))} /> : null}
        <TextareaField control={form.control} name="details" label="Details (optional)" rows={3} placeholder="Anything they should know" />
        <RecurrenceFields control={form.control} timeZone={timeZone} people={options} />
        <SwitchField control={form.control} name="requiresVerification" label="Check it when done" description="You’ll verify the work before it counts as finished." />
        {templates.length ? (
          <SelectField control={form.control} name="templateId" label="Checklist (optional)" options={[{ value: "", label: "No checklist" }, ...templates.map((t) => ({ value: t.id, label: `${t.title} (${t.itemCount} steps)` }))]} />
        ) : null}
      </form>
    </ResponsiveDialog>
  );
}
