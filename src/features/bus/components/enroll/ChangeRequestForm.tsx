"use client";

// BUS-03 Change request: rides, stop, add or remove a child, bus, or leave the programme. Effective from a date;
// the coordinator approves it and every approved change posts a new roster version to the bus channel.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { ChangeRequest, ChangeRequestType, Enrollment, EnrollmentOptions, Weekday } from "@/lib/api/domains/bus/types";
import { WEEKDAYS } from "@/lib/api/domains/bus/types";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { createChangeAction } from "../../actions";
import { changeStatusBadge, changeTypeLabel, weekdayLong, weekdayShort } from "../../labels";
import { newKey, showProblem } from "../BusClient";

const wd = z.enum(["mon", "tue", "wed", "thu", "fri"]);
const schema = z
  .object({
    type: z.enum(["rides", "stop", "add_child", "remove_child", "bus", "leave"]),
    childId: z.string(),
    am: z.array(wd),
    pm: z.array(wd),
    amStopId: z.string(),
    pmStopId: z.string(),
    schoolId: z.string(),
    grade: z.string(),
    effectiveDate: z.string().min(1, "Pick a date."),
    reason: z.string().min(1, "Add a reason.").max(500),
  })
  .superRefine((v, ctx) => {
    if (v.type !== "leave" && !v.childId) ctx.addIssue({ code: "custom", path: ["childId"], message: "Choose a child." });
    if (v.type === "stop" && !v.amStopId && !v.pmStopId) ctx.addIssue({ code: "custom", path: ["amStopId"], message: "Choose a new stop." });
    if ((v.type === "rides" || v.type === "add_child") && !v.am.length && !v.pm.length) ctx.addIssue({ code: "custom", path: ["am"], message: "Pick at least one ride." });
  });
type Values = z.infer<typeof schema>;

export function ChangeRequestForm({ ctx, options, enrollment, changes, initialType }: { ctx: { campId: string; busBase: string; timeZone: string }; options: EnrollmentOptions; enrollment: Enrollment; changes: ChangeRequest[]; initialType?: ChangeRequestType }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, setPending] = useState(false);
  const today = localDateInZone(new Date(), ctx.timeZone);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { type: initialType ?? "rides", childId: "", am: [...WEEKDAYS], pm: [...WEEKDAYS], amStopId: "", pmStopId: "", schoolId: "", grade: "", effectiveDate: today, reason: "" },
  });
  const { control } = form;
  const type = useWatch({ control, name: "type" });
  const enrolled = enrollment.children.filter((c) => c.included);
  const notEnrolled = options.children.filter((c) => !enrolled.some((e) => e.childId === c.id));
  const childOptions = (type === "add_child" ? notEnrolled.map((c) => ({ value: c.id, label: c.firstName })) : enrolled.map((c) => ({ value: c.childId, label: c.firstName })));
  const stopOpts = (dir: "am" | "pm") => options.stops.filter((s) => (dir === "am" ? s.amTime : s.pmTime)).map((s) => ({ value: s.id, label: `${s.name}, ${s.routeName}` }));

  const onSubmit = form.handleSubmit(async (v) => {
    setPending(true);
    const details = {
      ...(v.type === "rides" || v.type === "add_child" ? { am: v.am as Weekday[], pm: v.pm as Weekday[] } : {}),
      ...(v.type === "stop" || v.type === "add_child" ? { amStopId: v.amStopId || undefined, pmStopId: v.pmStopId || undefined } : {}),
      ...(v.type === "add_child" ? { schoolId: v.schoolId || undefined, grade: v.grade || undefined } : {}),
    };
    const r = await createChangeAction({ campId: ctx.campId, key: newKey(), type: v.type, childId: v.childId || undefined, details, effectiveDate: v.effectiveDate, reason: v.reason });
    setPending(false);
    if (r.ok) {
      toast.add({ title: "Request sent", description: "Your coordinator will review it.", type: "success" });
      router.push(ctx.busBase);
    } else showProblem(form, r.problem);
  });

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form noValidate onSubmit={onSubmit} className="grid gap-6 lg:col-span-2">
        {!online ? <OfflineBanner message="You're offline. Reconnect to send a request." /> : null}
        <SectionCard title="What would you like to change?">
          <RadioCardField
            name="type"
            control={control}
            label="Request"
            options={(["rides", "stop", "add_child", "remove_child", "leave"] as const).map((t) => ({
              value: t,
              title: changeTypeLabel[t],
              description: { rides: "Different days or directions.", stop: "A new pickup or drop-off stop.", add_child: options.window.state === "late" || options.window.state === "closed" ? "A late enrollment; the coordinator approves it." : "Another child joins this term.", remove_child: "A child stops riding.", leave: "Your household stops using the bus.", bus: "" }[t],
            }))}
          />
        </SectionCard>
        <SectionCard title="Details">
          <div className="grid gap-4">
            {type === "leave" ? (
              <Alert>
                <AlertDescription>All your children come off the roster from the date you pick. Your duty quota for the rest of the term is recalculated.</AlertDescription>
              </Alert>
            ) : (
              <SelectField name="childId" control={control} label="Child" options={childOptions} placeholder={childOptions.length ? "Choose a child" : "No children to choose"} />
            )}
            {type === "add_child" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField name="schoolId" control={control} label="School" options={options.schools.map((s) => ({ value: s.id, label: s.name }))} />
                <SelectField name="grade" control={control} label="Grade" options={options.grades.map((g) => ({ value: g, label: g }))} />
              </div>
            ) : null}
            {type === "rides" || type === "add_child" ? (
              (["am", "pm"] as const).map((d) => (
                <Controller
                  key={d}
                  control={control}
                  name={d}
                  render={({ field, fieldState }) => (
                    <fieldset className="flex flex-wrap items-center gap-2">
                      <legend className="mb-1 w-full text-sm font-medium">{d === "am" ? "Morning rides" : "Afternoon rides"}</legend>
                      {WEEKDAYS.map((day) => (
                        <Label key={day} className="flex min-h-11 min-w-16 items-center gap-2 rounded-md border px-3">
                          <Checkbox aria-label={`${weekdayLong[day]} ${d === "am" ? "morning" : "afternoon"}`} checked={field.value.includes(day)} onCheckedChange={(on) => field.onChange(on ? [...field.value, day] : field.value.filter((x) => x !== day))} />
                          {weekdayShort[day]}
                        </Label>
                      ))}
                      {fieldState.error ? <p role="alert" className="w-full text-sm text-destructive">{fieldState.error.message}</p> : null}
                    </fieldset>
                  )}
                />
              ))
            ) : null}
            {type === "stop" || type === "add_child" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField name="amStopId" control={control} label="Morning stop" options={stopOpts("am")} />
                <SelectField name="pmStopId" control={control} label="Afternoon stop" options={stopOpts("pm")} />
              </div>
            ) : null}
            <DateField name="effectiveDate" control={control} label="From" />
            <TextareaField name="reason" control={control} label="Reason" description="The coordinator sees this with your request." />
          </div>
        </SectionCard>
        <div>
          <SubmitButton type="submit" pending={pending} disabledReason={!online ? "You're offline." : undefined}>
            Send request
          </SubmitButton>
        </div>
      </form>
      <SectionCard title="Your requests">
        {changes.length ? (
          <ul className="divide-y">
            {changes.map((c) => (
              <li key={c.id} className="grid gap-1 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{changeTypeLabel[c.type]}</span>
                  <StatusBadge status={changeStatusBadge[c.status]!.status} label={changeStatusBadge[c.status]!.label} size="sm" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {c.summary} · sent {formatInZone(c.submittedAt, "date", ctx.timeZone)}
                </p>
                {c.decisionReason ? <p className="text-sm">Coordinator: {c.decisionReason}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No requests yet.</p>
        )}
      </SectionCard>
    </div>
  );
}
