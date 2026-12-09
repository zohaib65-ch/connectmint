"use client";

// Household people: the list of adults and staff, the person profile (HCL-02) with Edit role, Schedule, Message,
// employment details, login invitation, tasks, recognition and history, and member role changes.

import { zodResolver } from "@hookform/resolvers/zod";
import { BriefcaseIcon, CalendarClockIcon, MailIcon, MessageSquareIcon, PencilIcon, UserMinusIcon, UserPlusIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { CheckboxField, SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, MoneyField } from "@/components/forms/fields-advanced";
import { RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useOnline } from "@/hooks/use-online";
import type { AuditEntry, EmploymentType, HcPerson, JobRole, MemberProfile, PayFrequency, PersonProfile, StaffPermission, StaffProfile } from "@/lib/api/domains/home-connect/types";
import { endEmploymentAction, resendInvitationAction, updateEmploymentAction, updateMemberRoleAction, updateScheduleAction } from "../actions";
import { employmentTypeLabel, fmtDate, fmtMoney, jobRoleLabel, leaveTypeLabel, partOfDayLabel, payFrequencyLabel, permissionLabel, recognitionLabel, recurrenceText, staffStatusBadge } from "../labels";
import { newKey, PersonAvatar, useHcAction } from "./HcClient";
import { ScheduleField, scheduleSchema, scheduleText } from "./HcFormParts";

type Ctx = { campId: string; hcBase: string; base: string; timeZone: string; currency: string; manager: boolean; today: string };

// ---- People list ---------------------------------------------------------------------------------------------

export function PeopleList({ ctx, people }: { ctx: Ctx; people: HcPerson[] }) {
  const online = useOnline();
  const members = people.filter((p) => p.kind === "member");
  const staff = people.filter((p) => p.kind === "staff");
  const current = staff.filter((p) => p.status !== "ended");
  const ended = staff.filter((p) => p.status === "ended");
  const row = (p: HcPerson) => (
    <Item key={p.id} variant="outline" render={<Link href={`${ctx.hcBase}/people/${p.id}`} />}>
      <PersonAvatar person={p} />
      <ItemContent>
        <ItemTitle>{p.name}</ItemTitle>
        <ItemDescription>{p.kind === "member" ? (p.homeConnectRole === "manager" ? "Household manager" : "Contributor") : (p.jobTitle ?? (p.jobRole ? jobRoleLabel[p.jobRole] : "Staff"))}</ItemDescription>
      </ItemContent>
      <ItemActions>
        {p.kind === "member" ? (
          <StatusBadge status={p.homeConnectRole === "manager" ? "manager" : "contributor"} label={p.homeConnectRole === "manager" ? "Manager" : "Contributor"} size="sm" />
        ) : (
          <StatusBadge status={staffStatusBadge[p.status as "active"].status} label={staffStatusBadge[p.status as "active"].label} size="sm" />
        )}
      </ItemActions>
    </Item>
  );
  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You’re offline. Showing people as they were when you last loaded this page." /> : null}
      <SectionCard title="Household adults">
        <ItemGroup className="gap-2">{members.map(row)}</ItemGroup>
      </SectionCard>
      <SectionCard
        title="Staff"
        action={
          ctx.manager ? (
            <ButtonLink href={`${ctx.hcBase}/staff/new`} size="sm" className="min-h-11">
              <UserPlusIcon aria-hidden /> Add staff
            </ButtonLink>
          ) : undefined
        }
      >
        {current.length ? (
          <ItemGroup className="gap-2">{current.map(row)}</ItemGroup>
        ) : (
          <EmptyState icon={UsersIcon} title="No staff yet" description="Staff you add show here with their role and login status." className="border-0 p-4" />
        )}
      </SectionCard>
      {ended.length ? (
        <SectionCard title="Former staff">
          <ItemGroup className="gap-2">{ended.map(row)}</ItemGroup>
        </SectionCard>
      ) : null}
    </div>
  );
}

// ---- Profile -------------------------------------------------------------------------------------------------

export function PersonProfileScreen({ ctx, profile, history }: { ctx: Ctx; profile: PersonProfile; history: AuditEntry[] }) {
  return profile.kind === "member" ? <MemberProfileView ctx={ctx} profile={profile} /> : <StaffProfileView ctx={ctx} profile={profile} history={history} />;
}

const roleSchema = z.object({ role: z.enum(["manager", "contributor"]) });

function MemberProfileView({ ctx, profile }: { ctx: Ctx; profile: MemberProfile }) {
  const online = useOnline();
  const { exec, busy } = useHcAction();
  const [editing, setEditing] = useState(false);
  const form = useForm<z.infer<typeof roleSchema>>({ resolver: zodResolver(roleSchema), defaultValues: { role: profile.homeConnectRole } });
  const lastManager = profile.homeConnectRole === "manager" && profile.managerCount <= 1;
  const save = form.handleSubmit(async (v) => {
    const r = await exec("role", () => updateMemberRoleAction({ campId: ctx.campId, personId: profile.person.id, role: v.role, version: profile.version }), { success: "Role updated" });
    if (r.ok) setEditing(false);
  });
  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You’re offline. Role changes need a connection." /> : null}
      <SectionCard
        title="Profile"
        action={
          ctx.manager ? (
            <Button size="sm" variant="outline" className="min-h-11" disabled={!online || lastManager} title={lastManager ? "A household needs at least one manager." : undefined} onClick={() => setEditing(true)}>
              <PencilIcon aria-hidden /> Change role
            </Button>
          ) : undefined
        }
      >
        <div className="mb-4 flex items-center gap-3">
          <PersonAvatar person={profile.person} className="size-12" />
          <div>
            <p className="text-lg font-semibold">
              {profile.person.name}
              {profile.isSelf ? <span className="font-normal text-muted-foreground"> (you)</span> : null}
            </p>
            <StatusBadge status={profile.homeConnectRole} label={profile.homeConnectRole === "manager" ? "Household manager" : "Contributor"} size="sm" />
          </div>
        </div>
        <MetaList
          items={[
            { label: "What they can do", value: profile.homeConnectRole === "manager" ? "Everything: staff, leave, groceries review, expenses and settings." : "Add tasks, checklists, grocery items and meals. Can’t manage staff or money." },
            ...(profile.email ? [{ label: "Email", value: profile.email }] : []),
            ...(profile.phone ? [{ label: "Phone", value: profile.phone }] : []),
          ]}
        />
        {lastManager && ctx.manager ? <p className="mt-3 text-sm text-muted-foreground">This is the only household manager. Make someone else a manager first.</p> : null}
      </SectionCard>
      <ResponsiveDialog
        open={editing}
        onOpenChange={setEditing}
        title={`Role for ${profile.person.name}`}
        footer={
          <>
            <Button variant="outline" className="min-h-11" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <SubmitButton form="hc-role" pending={busy === "role"} className="min-h-11">
              Save role
            </SubmitButton>
          </>
        }
      >
        <form id="hc-role" noValidate onSubmit={save} className="py-2">
          <RadioCardField
            control={form.control}
            name="role"
            label="HomeConnect role"
            options={[
              { value: "manager", title: "Household manager", description: "Manages staff, leave, grocery review and expenses." },
              { value: "contributor", title: "Contributor", description: "Adds tasks, grocery items and meals." },
            ]}
          />
        </form>
      </ResponsiveDialog>
    </div>
  );
}

function StaffProfileView({ ctx, profile, history }: { ctx: Ctx; profile: StaffProfile; history: AuditEntry[] }) {
  const online = useOnline();
  const { exec, busy } = useHcAction();
  const [dialog, setDialog] = useState<"role" | "schedule" | "end" | null>(null);
  const e = profile.employment;
  const ended = profile.status === "ended";
  const canManage = ctx.manager && !ended;
  const login = profile.login;
  const loginText =
    login.state === "active"
      ? `Signed in${login.lastSignInAt ? `, last on ${fmtDate(login.lastSignInAt.slice(0, 10), "dayMonth")}` : ""}`
      : login.state === "invited"
        ? `Invitation sent by ${login.via === "phone" ? "text message" : "email"}${login.invitedAt ? ` on ${fmtDate(login.invitedAt.slice(0, 10), "dayMonth")}` : ""}. Not signed in yet.`
        : "No login. They can’t see tasks in the app.";

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You’re offline. Showing this profile as it was when you last loaded it. Changes need a connection." /> : null}
      {ended ? (
        <Alert>
          <AlertTitle>Employment ended</AlertTitle>
          <AlertDescription>
            {profile.person.name} stopped working for your household{e.endDate ? ` on ${fmtDate(e.endDate, "long")}` : ""}. Their history is kept; they can no longer see your household.
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <PersonAvatar person={profile.person} className="size-14" />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold">{profile.person.name}</p>
          <p className="text-sm text-muted-foreground">
            {e.jobTitle ?? jobRoleLabel[e.jobRole]} · {employmentTypeLabel[e.employmentType]}
          </p>
          <StatusBadge status={staffStatusBadge[profile.status].status} label={staffStatusBadge[profile.status].label} size="sm" />
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {canManage ? (
            <>
              <Button variant="outline" className="min-h-11" disabled={!online} onClick={() => setDialog("role")}>
                <BriefcaseIcon aria-hidden /> Edit role
              </Button>
              <Button variant="outline" className="min-h-11" disabled={!online} onClick={() => setDialog("schedule")}>
                <CalendarClockIcon aria-hidden /> Schedule
              </Button>
            </>
          ) : null}
          {!ended && login.state === "active" ? (
            <ButtonLink href={`${ctx.base}/messages/new?to=${profile.person.id}`} variant="outline" className="min-h-11">
              <MessageSquareIcon aria-hidden /> Message
            </ButtonLink>
          ) : null}
        </div>
      </div>
      {!ctx.manager && !ended ? (
        <Alert>
          <AlertDescription>Only household managers can change roles, schedules or employment.</AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="employment">
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="employment">Employment</TabsTrigger>
          <TabsTrigger value="schedule">Schedule</TabsTrigger>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="recognition">Recognition</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
        </TabsList>

        <TabsContent value="employment" className="mt-4 grid gap-6">
          <SectionCard title="Employment details">
            <MetaList
              items={[
                { label: "Role", value: jobRoleLabel[e.jobRole] },
                ...(e.jobTitle ? [{ label: "Title", value: e.jobTitle }] : []),
                { label: "Type", value: employmentTypeLabel[e.employmentType] },
                { label: "Started", value: fmtDate(e.startDate, "long") },
                ...(e.endDate ? [{ label: "Ended", value: fmtDate(e.endDate, "long") }] : []),
                ...(e.endReason ? [{ label: "Reason", value: e.endReason }] : []),
                ...(e.pay ? [{ label: "Pay", value: `${fmtMoney(e.pay.amount)} ${payFrequencyLabel[e.pay.frequency]}` }] : []),
                {
                  label: "May also",
                  value: e.permissions.length ? e.permissions.map((p) => permissionLabel[p].title).join(", ") : "Only do their tasks and checklists",
                },
              ]}
            />
          </SectionCard>
          <SectionCard title="Login">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm">{loginText}</p>
              {canManage && login.state === "invited" ? (
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={!online || busy !== null}
                  onClick={() => void exec("resend", () => resendInvitationAction({ campId: ctx.campId, staffId: profile.person.id }), { success: "Invitation sent again" })}
                >
                  <MailIcon aria-hidden /> Resend invitation
                </Button>
              ) : null}
            </div>
          </SectionCard>
          {canManage ? (
            <div>
              <Button variant="outline" className="min-h-11 text-destructive" disabled={!online} onClick={() => setDialog("end")}>
                <UserMinusIcon aria-hidden /> End employment
              </Button>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="schedule" className="mt-4 grid gap-6">
          <SectionCard title="Working days and hours">
            <p className="text-sm">{scheduleText(profile.schedule.days)}</p>
            <p className="mt-1 text-sm text-muted-foreground">Times are in the camp’s time zone ({ctx.timeZone}).</p>
          </SectionCard>
          <SectionCard title="Next 14 days">
            <ul className="grid gap-1 text-sm">
              {profile.next14Days.map((d) => (
                <li key={d.date} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 last:border-0">
                  <span className="font-medium">{fmtDate(d.date, "weekday")}</span>
                  <span className="flex items-center gap-2 text-muted-foreground">
                    {d.hours ? `${d.hours.start}–${d.hours.end}` : "Day off"}
                    {d.leave ? (
                      <StatusBadge
                        status={d.leave.status === "approved" ? "on_leave" : "pending"}
                        label={`${leaveTypeLabel[d.leave.type]}${d.leave.partOfDay !== "full" ? ` (${partOfDayLabel[d.leave.partOfDay].toLowerCase()})` : ""}${d.leave.status === "pending" ? ", pending" : ""}`}
                        size="sm"
                      />
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </SectionCard>
        </TabsContent>

        <TabsContent value="tasks" className="mt-4">
          <SectionCard title="Regular tasks">
            {profile.tasks.length ? (
              <ul className="grid gap-2 text-sm">
                {profile.tasks.map((t) => (
                  <li key={t.id}>
                    <Link href={`${ctx.hcBase}/tasks/${t.id}`} className="font-medium underline-offset-4 hover:underline">
                      {t.title}
                    </Link>
                    <span className="text-muted-foreground"> · {recurrenceText(t.recurrence)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No tasks assigned.</p>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="recognition" className="mt-4">
          <SectionCard
            title="Recognition history"
            action={
              !ended ? (
                <ButtonLink href={`${ctx.hcBase}/recognition?staff=${profile.person.id}&give=1`} size="sm" variant="outline" className="min-h-11">
                  Give recognition
                </ButtonLink>
              ) : undefined
            }
          >
            {profile.recognition.length ? (
              <ul className="grid gap-3 text-sm">
                {profile.recognition.map((r) => (
                  <li key={r.id}>
                    <p className="font-medium">{recognitionLabel[r.kind]}</p>
                    <p>“{r.message}”</p>
                    <p className="text-xs text-muted-foreground">
                      {r.givenBy.name} · {fmtDate(r.createdAt.slice(0, 10))}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No recognition yet.</p>
            )}
          </SectionCard>
        </TabsContent>

        <TabsContent value="history" className="mt-4">
          {history.length ? (
            <AuditTimeline entries={history.map((h) => ({ id: h.id, actor: h.actor, action: h.action, at: h.at, reason: h.detail }))} timeZone={ctx.timeZone} />
          ) : (
            <p className="text-sm text-muted-foreground">No changes recorded yet.</p>
          )}
        </TabsContent>
      </Tabs>

      {dialog === "role" ? <EmploymentDialog ctx={ctx} profile={profile} onClose={() => setDialog(null)} /> : null}
      {dialog === "schedule" ? <ScheduleDialog ctx={ctx} profile={profile} onClose={() => setDialog(null)} /> : null}
      {dialog === "end" ? <EndDialog ctx={ctx} profile={profile} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

// ---- Edit role -----------------------------------------------------------------------------------------------

export const jobRoleOptions = (Object.keys(jobRoleLabel) as JobRole[]).map((v) => ({ value: v, label: jobRoleLabel[v] }));
export const employmentTypeOptions = (Object.keys(employmentTypeLabel) as EmploymentType[]).map((v) => ({ value: v, label: employmentTypeLabel[v] }));
export const payFrequencyOptions = (Object.keys(payFrequencyLabel) as PayFrequency[]).map((v) => ({ value: v, label: payFrequencyLabel[v] }));

export const employmentSchema = z.object({
  jobRole: z.enum(["housekeeper", "cook", "driver", "gardener", "nanny", "caregiver", "other"]),
  jobTitle: z.string().max(60),
  employmentType: z.enum(["full_time", "part_time", "live_in", "occasional"]),
  payMinor: z.number().int().min(0).nullable(),
  payFrequency: z.enum(["hourly", "weekly", "monthly"]),
  request_groceries: z.boolean(),
  shop: z.boolean(),
  view_meal_plan: z.boolean(),
});
export type EmploymentValues = z.infer<typeof employmentSchema>;
export const permissionsOf = (v: Pick<EmploymentValues, StaffPermission>): StaffPermission[] => (["request_groceries", "shop", "view_meal_plan"] as const).filter((p) => v[p]);

/** Title and what the staff member may do, plus type and pay. */
export function EmploymentFields({ form, currency }: { form: ReturnType<typeof useForm<EmploymentValues>>; currency: string }) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField control={form.control} name="jobRole" label="Role" options={jobRoleOptions} />
        <TextField control={form.control} name="jobTitle" label="Title (optional)" placeholder="For example, Head housekeeper" />
      </div>
      <SelectField control={form.control} name="employmentType" label="Employment type" options={employmentTypeOptions} />
      <div className="grid gap-4 sm:grid-cols-2">
        <MoneyField control={form.control} name="payMinor" label="Pay (optional)" currency={currency} description="Only household managers see pay." />
        <SelectField control={form.control} name="payFrequency" label="Paid" options={payFrequencyOptions} />
      </div>
      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-medium">What they may do</legend>
        <p className="text-sm text-muted-foreground">Everyone can see and complete their own tasks and checklists, check in and request leave.</p>
        {(["request_groceries", "shop", "view_meal_plan"] as const).map((p) => (
          <CheckboxField key={p} control={form.control} name={p} label={permissionLabel[p].title} description={permissionLabel[p].description} />
        ))}
      </fieldset>
    </>
  );
}

function EmploymentDialog({ ctx, profile, onClose }: { ctx: Ctx; profile: StaffProfile; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const e = profile.employment;
  const form = useForm<EmploymentValues>({
    resolver: zodResolver(employmentSchema),
    defaultValues: {
      jobRole: e.jobRole,
      jobTitle: e.jobTitle ?? "",
      employmentType: e.employmentType,
      payMinor: e.pay?.amount.amountMinor ?? null,
      payFrequency: e.pay?.frequency ?? "monthly",
      request_groceries: e.permissions.includes("request_groceries"),
      shop: e.permissions.includes("shop"),
      view_meal_plan: e.permissions.includes("view_meal_plan"),
    },
  });
  const save = form.handleSubmit(async (v) => {
    const r = await exec(
      "emp",
      () =>
        updateEmploymentAction({
          campId: ctx.campId,
          staffId: profile.person.id,
          version: profile.version,
          employment: {
            jobRole: v.jobRole,
            jobTitle: v.jobTitle || undefined,
            employmentType: v.employmentType,
            pay: v.payMinor ? { amount: { amountMinor: v.payMinor, currency: ctx.currency }, frequency: v.payFrequency } : undefined,
            permissions: permissionsOf(v),
          },
        }),
      { success: "Role updated. They’ll see the change next time they open the app." },
    );
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit role for ${profile.person.name}`}
      description="Their title and what they may do for your household."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-emp" pending={busy === "emp"} className="min-h-11">
            Save role
          </SubmitButton>
        </>
      }
    >
      <form id="hc-emp" noValidate onSubmit={save} className="grid gap-5 py-2">
        <EmploymentFields form={form} currency={ctx.currency} />
      </form>
    </ResponsiveDialog>
  );
}

// ---- Schedule ------------------------------------------------------------------------------------------------

const scheduleForm = z.object({ days: scheduleSchema });

function ScheduleDialog({ ctx, profile, onClose }: { ctx: Ctx; profile: StaffProfile; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [outside, setOutside] = useState<{ taskId: string; occurrenceId: string; dueDate: string; dueTime: string; title: string }[] | null>(null);
  const form = useForm<z.infer<typeof scheduleForm>>({ resolver: zodResolver(scheduleForm), defaultValues: { days: profile.schedule.days } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("sched", () => updateScheduleAction({ campId: ctx.campId, staffId: profile.person.id, version: profile.version, days: v.days }), { success: "Schedule saved" });
    if (r.ok) {
      if (r.data.outsideHours.length) setOutside(r.data.outsideHours);
      else onClose();
    }
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Schedule for ${profile.person.name}`}
      description={`Working days and hours in ${ctx.timeZone}. Leave days come from approved leave requests.`}
      footer={
        outside ? (
          <Button className="min-h-11" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="outline" className="min-h-11" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton form="hc-sched" pending={busy === "sched"} className="min-h-11">
              Save schedule
            </SubmitButton>
          </>
        )
      }
    >
      {outside ? (
        <Alert className="my-2">
          <AlertTitle>Some tasks are now outside working hours</AlertTitle>
          <AlertDescription>
            <ul className="mt-2 grid gap-1">
              {outside.map((o) => (
                <li key={o.occurrenceId}>
                  <Link href={`${ctx.hcBase}/tasks/${o.taskId}?occurrence=${o.occurrenceId}`} className="underline underline-offset-4">
                    {o.title}
                  </Link>{" "}
                  · {fmtDate(o.dueDate, "weekday")} at {o.dueTime}
                </li>
              ))}
            </ul>
            <p className="mt-2">Open a task to change its time or reassign it.</p>
          </AlertDescription>
        </Alert>
      ) : (
        <form id="hc-sched" noValidate onSubmit={save} className="py-2">
          <ScheduleField control={form.control} name="days" />
        </form>
      )}
    </ResponsiveDialog>
  );
}

// ---- End employment ------------------------------------------------------------------------------------------

const endSchema = z.object({ endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the last day."), reason: z.string().max(300) });

function EndDialog({ ctx, profile, onClose }: { ctx: Ctx; profile: StaffProfile; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof endSchema>>({ resolver: zodResolver(endSchema), defaultValues: { endDate: ctx.today, reason: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("end", () => endEmploymentAction({ campId: ctx.campId, staffId: profile.person.id, key, endDate: v.endDate, reason: v.reason || undefined }), {
      success: `${profile.person.name}’s employment ends on ${fmtDate(v.endDate, "dayMonth")}`,
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`End employment for ${profile.person.name}?`}
      description="From the last day, they can’t see your household. Their open tasks become unassigned so you can reassign them. History is kept."
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-end" variant="destructive" pending={busy === "end"} className="min-h-11">
            End employment
          </SubmitButton>
        </>
      }
    >
      <form id="hc-end" noValidate onSubmit={save} className="grid gap-5 py-2">
        <DateField control={form.control} name="endDate" label="Last day" />
        <TextareaField control={form.control} name="reason" label="Reason (optional)" rows={3} description="Only household managers see this." />
      </form>
    </ResponsiveDialog>
  );
}
