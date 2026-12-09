"use client";

// BUS-02 Term enrollment: Enroll, or Decline / Private transport; children with school and grade; Mon–Fri AM/PM per
// child with date exceptions; stops; emergency contact; duty opt-in or exemption request; acknowledge terms; review
// and submit. Each step saves the server draft (If-Match), so a second guardian sees the same progress.

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2Icon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextField, TextareaField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StepperHeader } from "@/components/shared/data/StepperHeader";
import { MetaList } from "@/components/shared/display/MetaList";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Enrollment, EnrollmentOptions, Weekday } from "@/lib/api/domains/bus/types";
import { WEEKDAYS } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { declineBusAction, saveDraftAction, submitEnrollmentAction } from "../../actions";
import { problemText, weekdayLong, weekdayShort } from "../../labels";
import { newKey, showProblem } from "../BusClient";

const wd = z.enum(["mon", "tue", "wed", "thu", "fri"]);
const schema = z.object({
  decision: z.enum(["enroll", "private_transport", "not_needed"]),
  declineNote: z.string().max(300).optional(),
  children: z.array(z.object({ childId: z.string(), firstName: z.string(), included: z.boolean(), schoolId: z.string(), grade: z.string(), am: z.array(wd), pm: z.array(wd), amStopId: z.string().optional(), pmStopId: z.string().optional() })),
  exceptions: z.array(z.object({ childId: z.string().min(1, "Choose a child."), date: z.string().min(1, "Pick a date."), direction: z.enum(["am", "pm", "both"]), ride: z.enum(["not_riding", "riding"]) })),
  contacts: z.array(z.object({ name: z.string().min(1, "Enter a name.").max(80), relationship: z.string().min(1, "Enter the relationship.").max(40), phone: z.string().min(6, "Enter a phone number.").max(30) })),
  dutyChoice: z.enum(["opt_in", "exemption", ""]),
  volunteerIds: z.array(z.string()),
  reasonCodeId: z.string(),
  exemptionNote: z.string().max(500).optional(),
  acceptTerms: z.boolean(),
});
type Values = z.infer<typeof schema>;

const STEPS = [
  { id: "decision", label: "Decision" },
  { id: "children", label: "Children" },
  { id: "rides", label: "Rides" },
  { id: "stops", label: "Stops" },
  { id: "contact", label: "Emergency contact" },
  { id: "duty", label: "Duty" },
  { id: "review", label: "Review" },
];

export function EnrollWizard({ ctx, options, enrollment }: { ctx: { campId: string; busBase: string; base: string; timeZone: string }; options: EnrollmentOptions; enrollment: Enrollment }) {
  const router = useRouter();
  const online = useOnline();
  const [step, setStep] = useState(0);
  const [version, setVersion] = useState(enrollment.status === "draft" ? enrollment.version : 0);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<null | { status: string; capacityReached?: boolean }>(null);
  const w = options.window;
  const kids = options.children;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      decision: "enroll",
      children: kids.map((c) => {
        const saved = enrollment.children.find((x) => x.childId === c.id);
        return saved ?? { childId: c.id, firstName: c.firstName, included: true, schoolId: c.schoolId ?? "", grade: c.grade ?? "", am: [...WEEKDAYS], pm: [...WEEKDAYS] };
      }),
      exceptions: enrollment.exceptions,
      contacts: enrollment.contacts.length ? enrollment.contacts : [{ name: "", relationship: "", phone: "" }],
      dutyChoice: enrollment.duty?.choice ?? "",
      volunteerIds: enrollment.duty?.choice === "opt_in" ? enrollment.duty.volunteerIds : [],
      reasonCodeId: enrollment.duty?.choice === "exemption" ? enrollment.duty.reasonCodeId : "",
      exemptionNote: enrollment.duty?.choice === "exemption" ? enrollment.duty.note : "",
      acceptTerms: false,
    },
  });
  const { control, getValues, setError, clearErrors } = form;
  const exceptions = useFieldArray({ control, name: "exceptions" });
  const contacts = useFieldArray({ control, name: "contacts" });
  const decision = useWatch({ control, name: "decision" });
  const values = useWatch({ control }) as Values;
  const included = (values.children ?? []).filter((c) => c.included);
  const closed = w.state === "closed" || w.state === "unpublished";

  function validate(i: number): boolean {
    clearErrors();
    const v = getValues();
    let ok = true;
    const fail = (name: Parameters<typeof setError>[0], message: string) => {
      setError(name, { message });
      ok = false;
    };
    if (i === 1) {
      if (!v.children.some((c) => c.included)) fail("children", "Include at least one child.");
      v.children.forEach((c, n) => {
        if (!c.included) return;
        if (!c.schoolId) fail(`children.${n}.schoolId`, `Choose ${c.firstName}'s school.`);
        if (!c.grade) fail(`children.${n}.grade`, `Choose ${c.firstName}'s grade.`);
      });
    }
    if (i === 2) v.children.forEach((c, n) => c.included && !c.am.length && !c.pm.length && fail(`children.${n}.am`, `Pick at least one ride for ${c.firstName}.`));
    if (i === 3)
      v.children.forEach((c, n) => {
        if (!c.included) return;
        if (c.am.length && !c.amStopId) fail(`children.${n}.amStopId`, `Choose ${c.firstName}'s morning stop.`);
        if (c.pm.length && !c.pmStopId) fail(`children.${n}.pmStopId`, `Choose ${c.firstName}'s afternoon stop.`);
      });
    if (i === 4)
      v.contacts.forEach((c, n) => {
        if (!c.name.trim()) fail(`contacts.${n}.name`, "Enter a name.");
        if (!c.relationship.trim()) fail(`contacts.${n}.relationship`, "Enter the relationship.");
        if (c.phone.replace(/\D/g, "").length < 6) fail(`contacts.${n}.phone`, "Enter a phone number.");
      });
    if (i === 5) {
      if (!v.dutyChoice) fail("dutyChoice", "Choose duty or ask for an exemption.");
      if (v.dutyChoice === "opt_in" && !v.volunteerIds.length) fail("volunteerIds", "Pick at least one adult.");
      if (v.dutyChoice === "exemption" && !v.reasonCodeId) fail("reasonCodeId", "Choose a reason.");
    }
    if (i === 6 && !v.acceptTerms) fail("acceptTerms", "Accept the bus duty terms to submit.");
    return ok;
  }

  async function saveDraft(): Promise<number | null> {
    const v = getValues();
    const draft = {
      children: v.children,
      exceptions: v.exceptions,
      contacts: v.contacts.filter((c) => c.name || c.phone),
      duty: v.dutyChoice === "opt_in" ? { choice: "opt_in" as const, volunteerIds: v.volunteerIds } : v.dutyChoice === "exemption" && v.reasonCodeId ? { choice: "exemption" as const, reasonCodeId: v.reasonCodeId, note: v.exemptionNote, documentUploadIds: [] } : undefined,
    };
    setSaving(true);
    const r = await saveDraftAction({ campId: ctx.campId, draft, ifMatch: version ? String(version) : undefined });
    setSaving(false);
    if (r.ok) {
      setVersion(r.data.version);
      return r.data.version;
    }
    if (r.problem.status === 412) toast.add({ title: "Someone else saved this enrollment", description: problemText(r.problem), type: "error" });
    else showProblem(form, r.problem);
    return null;
  }

  async function next() {
    if (!validate(step)) return;
    if (step >= 1 && !(await saveDraft())) return;
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function decline() {
    setSaving(true);
    const r = await declineBusAction({ campId: ctx.campId, reason: decision === "private_transport" ? "private_transport" : "not_needed", note: getValues("declineNote") });
    setSaving(false);
    if (r.ok) {
      toast.add({ title: decision === "private_transport" ? "Saved: private transport" : "Saved: not using the bus", type: "success" });
      router.push(`${ctx.base}/home`);
    } else toast.add({ title: problemText(r.problem), type: "error" });
  }

  async function submit() {
    if (!validate(6)) return;
    const v = await saveDraft();
    if (!v) return;
    setSaving(true);
    const r = await submitEnrollmentAction({ campId: ctx.campId, draftVersion: v, key: newKey() });
    setSaving(false);
    if (r.ok) setDone(r.data);
    else showProblem(form, r.problem);
  }

  if (done) {
    return (
      <SectionCard title={done.status === "late_pending" ? "Late enrollment sent" : "You're enrolled"}>
        <div className="flex items-start gap-3">
          <CheckCircle2Icon className="mt-0.5 size-6 text-success" aria-hidden />
          <div className="grid gap-2 text-sm">
            <p>{done.status === "late_pending" ? "Your coordinator reviews late enrollments. You'll be told the outcome." : done.capacityReached ? "Some buses are full on the days you picked. Your coordinator will assign a bus and tell you." : "Your children are on the roster. Rides and live status are on your bus page."}</p>
            <ButtonLink href={ctx.busBase} className="min-h-11 justify-self-start">
              Go to Bus duty
            </ButtonLink>
          </div>
        </div>
      </SectionCard>
    );
  }

  const stopOpts = (dir: "am" | "pm") => options.stops.filter((s) => (dir === "am" ? s.amTime : s.pmTime)).map((s) => ({ value: s.id, label: `${s.name}, ${s.routeName} (${dir === "am" ? s.amTime : s.pmTime})` }));

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Reconnect to save your enrollment." /> : null}
      {w.state === "late" ? (
        <Alert>
          <AlertTitle>Late enrollment</AlertTitle>
          <AlertDescription>The enrollment window closed on {formatInZone(`${w.closesOn}T12:00:00Z`, "dateLong", "UTC")}. You can still apply until {w.lateUntil ? formatInZone(`${w.lateUntil}T12:00:00Z`, "dateLong", "UTC") : "the coordinator closes it"}; the coordinator approves late enrollments.</AlertDescription>
        </Alert>
      ) : closed ? (
        <Alert variant="destructive">
          <AlertTitle>{w.state === "unpublished" ? "Enrollment hasn't opened" : "Enrollment has closed"}</AlertTitle>
          <AlertDescription>{w.state === "unpublished" ? "Enrollment opens when the coordinator publishes the term." : "Ask your bus coordinator if you need a place this term."} You can still save private transport.</AlertDescription>
        </Alert>
      ) : (
        <p className="text-sm text-muted-foreground">
          Enrollment for {options.term.name} closes {formatInZone(`${w.closesOn}T12:00:00Z`, "dateLong", "UTC")} at {w.closesAt}.
        </p>
      )}

      <StepperHeader steps={decision === "enroll" ? STEPS : STEPS.slice(0, 1)} current={step} />

      <form noValidate onSubmit={(e) => e.preventDefault()} className="grid gap-6">
        {step === 0 ? (
          <SectionCard title="Will your children use the bus this term?">
            <RadioCardField
              name="decision"
              control={control}
              label="Choose one"
              options={[
                { value: "enroll", title: "Enroll", description: "Children ride the community bus. Households help with duty shifts." },
                { value: "private_transport", title: "Private transport", description: "You take your children yourselves. Bus duty is hidden for your household." },
                { value: "not_needed", title: "Decline", description: "You won't use the bus this term." },
              ]}
            />
            {decision !== "enroll" ? <div className="mt-4"><TextareaField name="declineNote" control={control} label="Note for the coordinator (optional)" /></div> : null}
          </SectionCard>
        ) : null}

        {step === 1 ? (
          <SectionCard title="Children">
            {kids.length ? (
              <div className="grid gap-4">
                {values.children?.map((c, n) => (
                  <fieldset key={c.childId} className="grid gap-3 rounded-lg border p-4">
                    <legend className="px-1 font-medium">{c.firstName}</legend>
                    <Controller
                      control={control}
                      name={`children.${n}.included`}
                      render={({ field }) => (
                        <Label className="flex min-h-11 items-center gap-3">
                          <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(Boolean(v))} /> Rides the bus this term
                        </Label>
                      )}
                    />
                    {c.included ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <SelectField name={`children.${n}.schoolId`} control={control} label="School" options={options.schools.map((s) => ({ value: s.id, label: s.name }))} />
                        <SelectField name={`children.${n}.grade`} control={control} label="Grade" options={options.grades.map((g) => ({ value: g, label: g }))} />
                      </div>
                    ) : null}
                  </fieldset>
                ))}
                {form.formState.errors.children?.message ? <p role="alert" className="text-sm text-destructive">{form.formState.errors.children.message}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">There are no school-age children in your household. Add them in My household first.</p>
            )}
          </SectionCard>
        ) : null}

        {step === 2 ? (
          <SectionCard title="Weekly rides">
            <div className="grid gap-6">
              {values.children?.map((c, n) =>
                c.included ? (
                  <fieldset key={c.childId} className="grid gap-2">
                    <legend className="font-medium">{c.firstName}</legend>
                    {(["am", "pm"] as const).map((d) => (
                      <Controller
                        key={d}
                        control={control}
                        name={`children.${n}.${d}`}
                        render={({ field, fieldState }) => (
                          <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`${c.firstName} ${d === "am" ? "morning" : "afternoon"} rides`}>
                            <span className="w-24 text-sm text-muted-foreground">{d === "am" ? "Morning" : "Afternoon"}</span>
                            {WEEKDAYS.map((day) => (
                              <Label key={day} className="flex min-h-11 min-w-16 items-center gap-2 rounded-md border px-3">
                                <Checkbox
                                  checked={(field.value as Weekday[]).includes(day)}
                                  aria-label={`${weekdayLong[day]} ${d === "am" ? "morning" : "afternoon"}`}
                                  onCheckedChange={(on) => field.onChange(on ? [...(field.value as Weekday[]), day] : (field.value as Weekday[]).filter((x) => x !== day))}
                                />
                                {weekdayShort[day]}
                              </Label>
                            ))}
                            {fieldState.error ? <p role="alert" className="w-full text-sm text-destructive">{fieldState.error.message}</p> : null}
                          </div>
                        )}
                      />
                    ))}
                  </fieldset>
                ) : null,
              )}
              <div className="grid gap-3">
                <h3 className="font-medium">Date exceptions</h3>
                <p className="text-sm text-muted-foreground">Days that differ from the weekly pattern, for example a known appointment.</p>
                {exceptions.fields.map((f, n) => (
                  <div key={f.id} className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
                    <SelectField name={`exceptions.${n}.childId`} control={control} label="Child" options={included.map((c) => ({ value: c.childId, label: c.firstName }))} />
                    <DateField name={`exceptions.${n}.date`} control={control} label="Date" />
                    <SelectField name={`exceptions.${n}.direction`} control={control} label="Ride" options={[{ value: "both", label: "Both" }, { value: "am", label: "Morning" }, { value: "pm", label: "Afternoon" }]} />
                    <SelectField name={`exceptions.${n}.ride`} control={control} label="Change" options={[{ value: "not_riding", label: "Not riding" }, { value: "riding", label: "Riding" }]} />
                    <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Remove exception" onClick={() => exceptions.remove(n)}>
                      <Trash2Icon aria-hidden />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" className="min-h-11 justify-self-start" onClick={() => exceptions.append({ childId: included[0]?.childId ?? "", date: options.term.startDate, direction: "both", ride: "not_riding" })}>
                  <PlusIcon aria-hidden /> Add a date exception
                </Button>
              </div>
            </div>
          </SectionCard>
        ) : null}

        {step === 3 ? (
          <SectionCard title="Stops">
            <div className="grid gap-4">
              {values.children?.map((c, n) =>
                c.included ? (
                  <fieldset key={c.childId} className="grid gap-3 sm:grid-cols-2">
                    <legend className="mb-2 font-medium">{c.firstName}</legend>
                    {c.am.length ? <SelectField name={`children.${n}.amStopId`} control={control} label="Morning pickup" options={stopOpts("am")} /> : null}
                    {c.pm.length ? <SelectField name={`children.${n}.pmStopId`} control={control} label="Afternoon drop-off" options={stopOpts("pm")} /> : null}
                  </fieldset>
                ) : null,
              )}
            </div>
          </SectionCard>
        ) : null}

        {step === 4 ? (
          <SectionCard title="Emergency contact">
            <p className="mb-4 text-sm text-muted-foreground">Only the volunteers on your child’s run and coordinators can see this, and each view is recorded.</p>
            <div className="grid gap-4">
              {contacts.fields.map((f, n) => (
                <div key={f.id} className="grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                  <TextField name={`contacts.${n}.name`} control={control} label="Name" />
                  <TextField name={`contacts.${n}.relationship`} control={control} label="Relationship" />
                  <TextField name={`contacts.${n}.phone`} control={control} label="Phone" type="tel" inputMode="tel" />
                  <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Remove contact" disabled={contacts.fields.length === 1} onClick={() => contacts.remove(n)}>
                    <Trash2Icon aria-hidden />
                  </Button>
                </div>
              ))}
              {contacts.fields.length < 3 ? (
                <Button type="button" variant="outline" className="min-h-11 justify-self-start" onClick={() => contacts.append({ name: "", relationship: "", phone: "" })}>
                  <PlusIcon aria-hidden /> Add another contact
                </Button>
              ) : null}
            </div>
          </SectionCard>
        ) : null}

        {step === 5 ? (
          <SectionCard title="Duty">
            <p className="mb-4 text-sm text-muted-foreground">
              Households help run the buses. With {included.length} {included.length === 1 ? "child" : "children"} enrolled, your household covers {options.quotaPreview.find((q) => q.children === Math.min(3, Math.max(1, included.length)))?.shifts ?? 0} shifts this term.
            </p>
            <RadioCardField
              name="dutyChoice"
              control={control}
              label="Choose one"
              options={[
                { value: "opt_in", title: "We'll take duty shifts", description: "Pick the adults who will volunteer." },
                { value: "exemption", title: "Ask for an exemption", description: "The coordinator reviews it with a reason code." },
              ]}
            />
            {values.dutyChoice === "opt_in" ? (
              <Controller
                control={control}
                name="volunteerIds"
                render={({ field, fieldState }) => (
                  <fieldset className="mt-4 grid gap-2">
                    <legend className="mb-1 text-sm font-medium">Volunteers</legend>
                    {options.adults.map((a) => (
                      <Label key={a.id} className="flex min-h-11 items-center gap-3 rounded-md border px-3">
                        <Checkbox checked={field.value.includes(a.id)} onCheckedChange={(on) => field.onChange(on ? [...field.value, a.id] : field.value.filter((x) => x !== a.id))} />
                        {a.name}
                      </Label>
                    ))}
                    {fieldState.error ? <p role="alert" className="text-sm text-destructive">{fieldState.error.message}</p> : null}
                  </fieldset>
                )}
              />
            ) : null}
            {values.dutyChoice === "exemption" ? (
              <div className="mt-4 grid gap-3">
                <SelectField name="reasonCodeId" control={control} label="Reason" options={options.reasonCodes.map((c) => ({ value: c.id, label: c.name }))} />
                <TextareaField name="exemptionNote" control={control} label="Details (optional)" description="Only coordinators see this." />
              </div>
            ) : null}
          </SectionCard>
        ) : null}

        {step === 6 ? (
          <SectionCard title="Review and submit">
            <MetaList
              items={[
                { label: "Term", value: options.term.name },
                ...included.map((c) => ({
                  label: c.firstName,
                  value: `${options.schools.find((s) => s.id === c.schoolId)?.name ?? ""}, ${c.grade}. AM ${c.am.map((d) => weekdayShort[d]).join(" ") || "none"}; PM ${c.pm.map((d) => weekdayShort[d]).join(" ") || "none"}. ${[options.stops.find((s) => s.id === c.amStopId)?.name, options.stops.find((s) => s.id === c.pmStopId)?.name].filter(Boolean).join(" / ")}`,
                })),
                { label: "Date exceptions", value: values.exceptions?.length ? `${values.exceptions.length}` : "None" },
                { label: "Emergency contact", value: (values.contacts ?? []).map((c) => `${c.name} (${c.relationship})`).join(", ") },
                { label: "Duty", value: values.dutyChoice === "opt_in" ? `Volunteers: ${options.adults.filter((a) => values.volunteerIds?.includes(a.id)).map((a) => a.name).join(", ")}` : `Exemption requested: ${options.reasonCodes.find((r) => r.id === values.reasonCodeId)?.name ?? ""}` },
              ]}
            />
            <div className="mt-4">
              <Controller
                control={control}
                name="acceptTerms"
                render={({ field, fieldState }) => (
                  <div className="grid gap-1">
                    <Label className="flex min-h-11 items-center gap-3">
                      <Checkbox checked={field.value} aria-invalid={fieldState.invalid} onCheckedChange={(v) => field.onChange(Boolean(v))} />
                      I accept the bus duty terms, including duty shifts and the ride-change cutoffs.
                    </Label>
                    <ButtonLink href={`${ctx.base}/guide/${options.termsSlug}`} variant="link" className="justify-self-start px-0">
                      Read the bus duty terms
                    </ButtonLink>
                    {fieldState.error ? <p role="alert" className="text-sm text-destructive">{fieldState.error.message}</p> : null}
                  </div>
                )}
              />
            </div>
          </SectionCard>
        ) : null}

        <div className="flex flex-wrap justify-between gap-3">
          <Button type="button" variant="outline" className="min-h-11" disabled={step === 0} onClick={() => setStep((s) => Math.max(0, s - 1))}>
            Back
          </Button>
          {step === 0 && decision !== "enroll" ? (
            <SubmitButton type="button" pending={saving} disabledReason={!online ? "You're offline." : undefined} onClick={() => void decline()}>
              Save decision
            </SubmitButton>
          ) : step < STEPS.length - 1 ? (
            <SubmitButton type="button" pending={saving} disabledReason={!online ? "You're offline." : step === 0 && closed ? "Enrollment isn't open." : !kids.length && step === 1 ? "No children to enroll." : undefined} onClick={() => void next()}>
              {step === 0 ? "Start enrollment" : "Save and continue"}
            </SubmitButton>
          ) : (
            <SubmitButton type="button" pending={saving} disabledReason={!online ? "You're offline." : closed ? "Enrollment isn't open." : undefined} onClick={() => void submit()}>
              {w.state === "late" ? "Send late enrollment" : "Submit enrollment"}
            </SubmitButton>
          )}
        </div>
        {version ? <p className="text-xs text-muted-foreground">Draft saved. Another guardian in your household sees the same draft.</p> : null}
      </form>
    </div>
  );
}
