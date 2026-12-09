"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BellIcon, CalendarIcon, ChevronLeftIcon, ChevronRightIcon, ClipboardListIcon, ListChecksIcon, MapPinIcon, MoreHorizontalIcon, PlusIcon, ShoppingCartIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { PersonField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { CalendarGrid, type CalendarItem } from "@/components/shared/data/CalendarGrid";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldError, FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useOnline } from "@/hooks/use-online";
import type { GroupDetail, GroupEvent, GroupMember, GroupTodo, SharedList, SignupSheet } from "@/lib/api/domains/groups/types";
import { localDateInZone, zonedToUtc } from "@/lib/format/date";
import { enqueue, listOutbox, onOutboxChange, removeItem, updateItem, type OutboxItem } from "@/lib/offline/outbox";
import { newKey } from "../../messaging/adapters";
import {
  addListItemAction,
  cancelEventAction,
  claimSlotAction,
  createEventAction,
  createListAction,
  createSignupAction,
  createTodoAction,
  deleteListAction,
  deleteTodoAction,
  removeListItemAction,
  tickListItemAction,
  updateEventAction,
  updateTodoAction,
} from "../actions";
import { reminderOptions } from "../labels";
import { eventSchema, signupSchema, todoSchema, type EventValues, type SignupValues, type TodoValues } from "../schemas";
import { eventWhen, RsvpControl } from "./GroupEmbeds";

type Ctx = { campId: string; groupId: string; timeZone: string; online: boolean };
type TodoTick = { scope: "group_todo"; groupId: string; todoId: string; done: boolean };
type ListTick = { scope: "group_list"; groupId: string; listId: string; itemId: string; checked: boolean };

type Props = {
  campId: string;
  timeZone: string;
  group: GroupDetail;
  view: string;
  events: GroupEvent[];
  signups: SignupSheet[];
  todos: GroupTodo[];
  lists: SharedList[];
  members: GroupMember[];
};

/** GRP-04: coordination. Events with RSVPs, sign-up sheets, to-dos with reminders, and shared lists. */
export function GroupPlan({ campId, timeZone, group, view, events: initialEvents, signups: initialSignups, todos: initialTodos, lists: initialLists, members }: Props) {
  const router = useRouter();
  const online = useOnline();
  const ctx: Ctx = { campId, groupId: group.id, timeZone, online };
  const [tab, setTab] = useState(["events", "signups", "todos", "lists"].includes(view) ? view : "events");

  return (
    <div className="space-y-4">
      <OfflineBanner message="You're offline. Ticks on to-dos and lists are saved and sync when you reconnect. Other changes need a connection." />
      {group.archived ? (
        <Alert>
          <AlertDescription>This group is archived. Plans are read-only.</AlertDescription>
        </Alert>
      ) : null}
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(String(v));
          router.replace(`?view=${v}`, { scroll: false });
        }}
      >
        <TabsList className="w-full justify-start overflow-x-auto">
          <TabsTrigger value="events">Events</TabsTrigger>
          <TabsTrigger value="signups">Sign-ups</TabsTrigger>
          <TabsTrigger value="todos">To-dos</TabsTrigger>
          <TabsTrigger value="lists">Lists</TabsTrigger>
        </TabsList>
        <TabsContent value="events" className="pt-4">
          <EventsPanel ctx={ctx} group={group} initial={initialEvents} />
        </TabsContent>
        <TabsContent value="signups" className="pt-4">
          <SignupsPanel ctx={ctx} group={group} initial={initialSignups} />
        </TabsContent>
        <TabsContent value="todos" className="pt-4">
          <TodosPanel ctx={ctx} group={group} initial={initialTodos} members={members} />
        </TabsContent>
        <TabsContent value="lists" className="pt-4">
          <ListsPanel ctx={ctx} group={group} initial={initialLists} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ---- Events ----
function EventsPanel({ ctx, group, initial }: { ctx: Ctx; group: GroupDetail; initial: GroupEvent[] }) {
  const router = useRouter();
  const [events, setEvents] = useState(initial);
  const [editing, setEditing] = useState<GroupEvent | "new" | null>(null);
  const [cancelling, setCancelling] = useState<GroupEvent | null>(null);
  const [showPast, setShowPast] = useState(false);
  const upcoming = events.filter((e) => !e.past).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  const past = events.filter((e) => e.past);
  const update = (e: GroupEvent) => setEvents((cur) => (cur.some((x) => x.id === e.id) ? cur.map((x) => (x.id === e.id ? e : x)) : [...cur, e]));
  const canCreate = group.canCreateEvent;
  // List or month calendar; the layout, month and selected day live in the URL so links and Back work.
  const params = useSearchParams();
  const pathname = usePathname();
  const layout = params.get("layout") === "calendar" ? "calendar" : "list";
  const today = localDateInZone(new Date(), ctx.timeZone);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get("day") ?? "") ? params.get("day")! : undefined;
  const month = /^\d{4}-\d{2}$/.test(params.get("month") ?? "") ? params.get("month")! : (day ?? today).slice(0, 7);
  const href = (next: Record<string, string | undefined>) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("view", "events");
    for (const [k, v] of Object.entries(next)) if (v) sp.set(k, v); else sp.delete(k);
    return `${pathname}?${sp.toString()}`;
  };
  const shiftMonth = (by: number) => {
    const d = new Date(`${month}-15T12:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + by);
    return d.toISOString().slice(0, 7);
  };
  const calendarItems: CalendarItem[] = events
    .filter((e) => !e.cancelled)
    .map((e) => ({
      id: e.id,
      title: e.title,
      start: zonedToUtc(e.date, e.startTime, ctx.timeZone),
      end: zonedToUtc(e.date, e.endTime ?? e.startTime, ctx.timeZone),
      kind: "event",
      href: href({ layout: "calendar", month: e.date.slice(0, 7), day: e.date }),
    }));
  const dayEvents = (day ? events.filter((e) => e.date === day) : events.filter((e) => e.date.startsWith(month))).sort((a, b) =>
    (a.date + a.startTime).localeCompare(b.date + b.startTime),
  );

  const card = (e: GroupEvent) => (
    <li key={e.id} className="space-y-3 rounded-card border bg-card p-4 shadow-card">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{e.title}</p>
          <ul className="mt-1 space-y-1 text-sm text-muted-foreground">
            <li className="flex items-center gap-2">
              <CalendarIcon aria-hidden className="size-4" />
              {eventWhen(e, ctx.timeZone)}
            </li>
            {e.location ? (
              <li className="flex items-center gap-2">
                <MapPinIcon aria-hidden className="size-4" />
                {e.location}
              </li>
            ) : null}
            <li className="flex items-center gap-2">
              <UsersIcon aria-hidden className="size-4" />
              {e.going} going{e.capacity ? ` of ${e.capacity}` : ""} · {e.maybe} maybe
              {e.rsvpBy && !e.rsvpClosed ? (
                <>
                  {" "}
                  · RSVP by <DateText value={e.rsvpBy} format="date" timeZone={ctx.timeZone} />
                </>
              ) : null}
            </li>
          </ul>
        </div>
        {e.cancelled ? <StatusBadge status="cancelled" /> : null}
        {e.canEdit && !e.cancelled && !e.past ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${e.title}`} disabled={!ctx.online} />}>
              <MoreHorizontalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setEditing(e)}>Edit</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => setCancelling(e)}>
                Cancel event
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
      {e.description ? <p className="text-sm">{e.description}</p> : null}
      <RsvpControl event={e} ctx={ctx} onChange={update} />
    </li>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {canCreate ? (
          <Button className="h-11" disabled={!ctx.online} onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden />
            New event
          </Button>
        ) : null}
        <ToggleGroup
          aria-label="Event layout"
          className="ml-auto"
          value={[layout]}
          onValueChange={(v: string[]) => {
            const next = v[0];
            if (next && next !== layout) router.replace(href({ layout: next === "calendar" ? "calendar" : undefined, day: undefined, month: undefined }), { scroll: false });
          }}
        >
          <ToggleGroupItem value="list" className="h-11 px-4">
            List
          </ToggleGroupItem>
          <ToggleGroupItem value="calendar" className="h-11 px-4">
            Month
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      {layout === "calendar" ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <ButtonLink href={href({ layout: "calendar", month: shiftMonth(-1), day: undefined })} variant="outline" size="icon" className="size-11" aria-label="Previous month" scroll={false}>
              <ChevronLeftIcon aria-hidden />
            </ButtonLink>
            <h3 className="min-w-40 text-center font-semibold">{new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-15T12:00:00Z`))}</h3>
            <ButtonLink href={href({ layout: "calendar", month: shiftMonth(1), day: undefined })} variant="outline" size="icon" className="size-11" aria-label="Next month" scroll={false}>
              <ChevronRightIcon aria-hidden />
            </ButtonLink>
            {month !== today.slice(0, 7) ? (
              <ButtonLink href={href({ layout: "calendar", month: undefined, day: undefined })} variant="ghost" className="h-11" scroll={false}>
                This month
              </ButtonLink>
            ) : null}
          </div>
          <div className="hidden sm:block">
            <CalendarGrid view="month" items={calendarItems} anchorDate={`${month}-01`} timeZone={ctx.timeZone} today={today} dayHref={(d) => href({ layout: "calendar", month: d.slice(0, 7), day: d })} />
          </div>
          <div className="sm:hidden">
            <CalendarGrid view="agenda" items={calendarItems.filter((i) => localDateInZone(i.start, ctx.timeZone).startsWith(month))} anchorDate={`${month}-01`} timeZone={ctx.timeZone} today={today} />
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold">{day ? <DateText value={zonedToUtc(day, "12:00", ctx.timeZone)} format="date" timeZone={ctx.timeZone} /> : "This month"}</h3>
              {day ? (
                <ButtonLink href={href({ layout: "calendar", month, day: undefined })} variant="ghost" size="sm" scroll={false}>
                  Show the whole month
                </ButtonLink>
              ) : null}
            </div>
            {dayEvents.length ? (
              <ul className="grid gap-3 lg:grid-cols-2">{dayEvents.map(card)}</ul>
            ) : (
              <EmptyState
                icon={CalendarIcon}
                title={day ? "No events on this day" : "No events this month"}
                description={day ? "Pick another day in the calendar, or show the whole month." : "Use the arrows to see other months."}
              />
            )}
          </div>
        </div>
      ) : upcoming.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="No upcoming events"
          description={canCreate ? "Plan a get-together. Members can RSVP right from the chat." : "Admins and moderators can add events in this group."}
        />
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">{upcoming.map(card)}</ul>
      )}
      {past.length && layout === "list" ? (
        <div className="space-y-3">
          <Button variant="outline" className="h-11" onClick={() => setShowPast((s) => !s)} aria-expanded={showPast}>
            {showPast ? "Hide past events" : `Show past events (${past.length})`}
          </Button>
          {showPast ? <ul className="grid gap-3 lg:grid-cols-2">{past.map(card)}</ul> : null}
        </div>
      ) : null}
      {editing ? <EventDialog ctx={ctx} event={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={update} /> : null}
      <ConfirmDialog
        open={cancelling !== null}
        onOpenChange={(o) => !o && setCancelling(null)}
        title={`Cancel ${cancelling?.title ?? "this event"}?`}
        description={`Everyone who RSVP'd gets a notification. ${cancelling ? `${cancelling.going} people said they're going.` : ""}`}
        confirmLabel="Cancel event"
        cancelLabel="Keep event"
        tone="destructive"
        onConfirm={async () => {
          const r = await cancelEventAction({ campId: ctx.campId, groupId: ctx.groupId, eventId: cancelling!.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't cancel the event.", type: "error" });
            return false;
          }
          update({ ...cancelling!, cancelled: true });
          toast.add({ title: "Event cancelled", type: "success" });
          setCancelling(null);
        }}
      />
    </div>
  );
}

function EventDialog({ ctx, event, onClose, onSaved }: { ctx: Ctx; event: GroupEvent | null; onClose: () => void; onSaved: (e: GroupEvent) => void }) {
  const today = localDateInZone(new Date(), ctx.timeZone);
  const form = useForm<EventValues>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      title: event?.title ?? "",
      date: event?.date ?? "",
      startTime: event?.startTime ?? "",
      endTime: event?.endTime ?? "",
      location: event?.location ?? "",
      description: event?.description ?? "",
      capacity: event?.capacity ? String(event.capacity) : "",
      allowGuests: event?.allowGuests ?? false,
      rsvpBy: event?.rsvpBy ?? "",
    },
  });
  const [error, setError] = useState<string | null>(null);
  const submit = form.handleSubmit(async (v) => {
    setError(null);
    const payload = {
      title: v.title,
      date: v.date,
      startTime: v.startTime,
      endTime: v.endTime || undefined,
      location: v.location || undefined,
      description: v.description || undefined,
      capacity: v.capacity ? Number(v.capacity) : undefined,
      allowGuests: v.allowGuests,
      rsvpBy: v.rsvpBy || undefined,
    };
    const r = event
      ? await updateEventAction({ campId: ctx.campId, groupId: ctx.groupId, eventId: event.id, version: event.version, event: payload })
      : await createEventAction({ campId: ctx.campId, groupId: ctx.groupId, event: payload });
    if (!r.ok) {
      const dateErr = r.problem.errors?.find((e) => e.field === "date");
      if (dateErr) return form.setError("date", { message: dateErr.message });
      return setError(r.problem.detail ?? "Couldn't save the event.");
    }
    onSaved(r.data);
    toast.add({ title: event ? "Event updated" : "Event created and posted in the chat", type: "success" });
    onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={event ? "Edit event" : "New event"}
      description="Times are in camp time."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton className="h-11" pending={form.formState.isSubmitting} disabled={!ctx.online} onClick={() => void submit()}>
            {event ? "Save" : "Create event"}
          </SubmitButton>
        </>
      }
    >
      <form noValidate onSubmit={submit}>
        {error ? (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField name="title" control={form.control} label="Title" />
          <DateField name="date" control={form.control} label="Date" disabled={(d) => localDateInZone(d, ctx.timeZone) < today} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TimeField name="startTime" control={form.control} label="Starts" />
            <TimeField name="endTime" control={form.control} label="Ends (optional)" />
          </div>
          <TextField name="location" control={form.control} label="Where (optional)" />
          <TextareaField name="description" control={form.control} label="Details (optional)" rows={3} />
          <TextField name="capacity" control={form.control} label="Places (optional)" inputMode="numeric" description="Leave empty for no limit." />
          <SwitchField name="allowGuests" control={form.control} label="Members can bring guests" />
          <DateField name="rsvpBy" control={form.control} label="Close RSVPs on (optional)" disabled={(d) => localDateInZone(d, ctx.timeZone) < today} />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

// ---- Sign-up sheets ----
function SignupsPanel({ ctx, group, initial }: { ctx: Ctx; group: GroupDetail; initial: SignupSheet[] }) {
  const [sheets, setSheets] = useState(initial);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const replace = (s: SignupSheet) => setSheets((cur) => (cur.some((x) => x.id === s.id) ? cur.map((x) => (x.id === s.id ? s : x)) : [s, ...cur]));

  async function claim(sheet: SignupSheet, slotId: string, on: boolean) {
    if (!ctx.online) return toast.add({ title: "You're offline. Connect to sign up.", type: "error" });
    setBusy(slotId);
    const r = await claimSlotAction({ campId: ctx.campId, groupId: ctx.groupId, signupId: sheet.id, slotId, claim: on });
    setBusy(null);
    if (!r.ok) {
      toast.add({ title: r.problem.detail ?? "Couldn't update your sign-up.", type: "error" });
      const current = r.problem.current as SignupSheet | undefined;
      if (current?.id) replace(current);
      return;
    }
    replace(r.data);
  }

  return (
    <div className="space-y-4">
      {group.canCreateEvent ? (
        <Button className="h-11" disabled={!ctx.online} onClick={() => setCreating(true)}>
          <PlusIcon aria-hidden />
          New sign-up sheet
        </Button>
      ) : null}
      {sheets.length === 0 ? (
        <EmptyState icon={ClipboardListIcon} title="No sign-up sheets" description="Use a sheet when you need volunteers for set jobs or times." />
      ) : (
        sheets.map((s) => (
          <SectionCard key={s.id} title={s.title}>
            {s.description ? <p className="mb-3 text-sm text-muted-foreground">{s.description}</p> : null}
            <ul className="divide-y">
              {s.slots.map((slot) => {
                const full = slot.taken >= slot.capacity;
                return (
                  <li key={slot.id} className="flex flex-wrap items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        {slot.label}
                        {slot.date || slot.time ? (
                          <span className="ms-2 text-sm font-normal text-muted-foreground">
                            {slot.date ? <DateText value={slot.date} format="date" timeZone={ctx.timeZone} /> : null} {slot.time}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {slot.taken} of {slot.capacity} filled{slot.names.length ? `: ${slot.names.join(", ")}` : ""}
                      </p>
                      <Progress value={(slot.taken / slot.capacity) * 100} className="mt-1 h-1.5" aria-label={`${slot.taken} of ${slot.capacity} filled`} />
                    </div>
                    {slot.mine ? (
                      <Button variant="outline" className="h-11" disabled={busy === slot.id || group.archived} onClick={() => void claim(s, slot.id, false)}>
                        Remove me
                      </Button>
                    ) : (
                      <Button className="h-11" disabled={full || busy === slot.id || group.archived} onClick={() => void claim(s, slot.id, true)}>
                        {full ? "Full" : "Sign up"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </SectionCard>
        ))
      )}
      {creating ? <SignupDialog ctx={ctx} onClose={() => setCreating(false)} onSaved={replace} /> : null}
    </div>
  );
}

function SignupDialog({ ctx, onClose, onSaved }: { ctx: Ctx; onClose: () => void; onSaved: (s: SignupSheet) => void }) {
  const form = useForm<SignupValues>({ resolver: zodResolver(signupSchema), defaultValues: { title: "", description: "", slots: [{ label: "", capacity: "1" }] } });
  const slots = useFieldArray({ control: form.control, name: "slots" });
  const [error, setError] = useState<string | null>(null);
  const submit = form.handleSubmit(async (v) => {
    const r = await createSignupAction({
      campId: ctx.campId,
      groupId: ctx.groupId,
      sheet: { title: v.title, description: v.description || undefined, slots: v.slots.map((s) => ({ label: s.label, capacity: Number(s.capacity) })) },
    });
    if (!r.ok) return setError(r.problem.detail ?? "Couldn't create the sheet.");
    onSaved(r.data);
    toast.add({ title: "Sign-up sheet created", type: "success" });
    onClose();
  });
  const errs = form.formState.errors.slots;
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New sign-up sheet"
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton className="h-11" pending={form.formState.isSubmitting} disabled={!ctx.online} onClick={() => void submit()}>
            Create sheet
          </SubmitButton>
        </>
      }
    >
      <form noValidate onSubmit={submit}>
        {error ? (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField name="title" control={form.control} label="Title" placeholder="Fun run volunteers" />
          <TextareaField name="description" control={form.control} label="Description (optional)" rows={2} />
          <FieldSet>
            <FieldLegend variant="label">Slots</FieldLegend>
            {slots.fields.map((f, i) => (
              <div key={f.id} className="flex items-start gap-2">
                <div className="flex-1">
                  <Input aria-label={`Slot ${i + 1} name`} placeholder="Water table" {...form.register(`slots.${i}.label`)} aria-invalid={Boolean(errs?.[i]?.label)} className="h-11 text-base md:text-sm" />
                  {errs?.[i]?.label ? <FieldError errors={[errs[i]!.label!]} /> : null}
                </div>
                <div className="w-20">
                  <Input placeholder="0" aria-label={`Slot ${i + 1} places`} inputMode="numeric" {...form.register(`slots.${i}.capacity`)} aria-invalid={Boolean(errs?.[i]?.capacity)} className="h-11 text-base md:text-sm" />
                  {errs?.[i]?.capacity ? <FieldError errors={[errs[i]!.capacity!]} /> : null}
                </div>
                {slots.fields.length > 1 ? (
                  <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={`Remove slot ${i + 1}`} onClick={() => slots.remove(i)}>
                    <Trash2Icon aria-hidden />
                  </Button>
                ) : null}
              </div>
            ))}
            {errs?.root ? <FieldError errors={[errs.root]} /> : null}
            <Button type="button" variant="outline" className="h-11 w-fit" onClick={() => slots.append({ label: "", capacity: "1" })} disabled={slots.fields.length >= 30}>
              <PlusIcon aria-hidden />
              Add slot
            </Button>
          </FieldSet>
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

// ---- Offline ticks shared by to-dos and lists ----
function useQueuedTicks<T extends TodoTick | ListTick>(campId: string, groupId: string, scope: T["scope"], send: (p: T, key: string) => Promise<{ ok: boolean; error?: string; retryable?: boolean }>) {
  const [queued, setQueued] = useState<Record<string, { state: OutboxItem["state"]; error?: string }>>({});
  const online = useOnline();
  const keyOf = (p: T) => ("todoId" in p ? p.todoId : p.itemId);
  const mine = useCallback((i: OutboxItem) => {
    const p = i.payload as Partial<T>;
    return i.campId === campId && p.scope === scope && p.groupId === groupId;
  }, [campId, groupId, scope]);

  const load = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter(mine);
    setQueued(Object.fromEntries(list.map((i) => [keyOf(i.payload as T), { state: i.state, error: i.error }])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine]);

  const flush = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter((i) => mine(i) && i.state !== "failed");
    for (const item of list) {
      await updateItem({ ...item, state: "syncing" });
      const r = await send(item.payload as T, item.idempotencyKey).catch(() => ({ ok: false, retryable: true, error: "Network error" }));
      if (r.ok) await removeItem(item.id);
      else {
        await updateItem({ ...item, state: r.retryable ? "queued" : "failed", error: r.error });
        if (r.retryable) break;
      }
    }
    void load();
  }, [mine, send, load]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    const off = onOutboxChange(() => void load());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [load]);

  useEffect(() => {
    if (!online) return;
    const t = setTimeout(() => void flush(), 0);
    return () => clearTimeout(t);
  }, [online, flush]);

  return { queued, queue: (kind: "task_tick" | "checklist_tick", p: T) => enqueue(kind, campId, p) };
}

// ---- To-dos ----
function TodosPanel({ ctx, group, initial, members }: { ctx: Ctx; group: GroupDetail; initial: GroupTodo[]; members: GroupMember[] }) {
  const [todos, setTodos] = useState(initial);
  const [editing, setEditing] = useState<GroupTodo | "new" | null>(null);
  const [deleting, setDeleting] = useState<GroupTodo | null>(null);
  const [filter, setFilter] = useState<"open" | "done">("open");
  const replace = (t: GroupTodo) => setTodos((cur) => (cur.some((x) => x.id === t.id) ? cur.map((x) => (x.id === t.id ? t : x)) : [t, ...cur]));
  const send = useCallback(
    async (p: TodoTick, key: string) => {
      const r = await updateTodoAction({ campId: ctx.campId, groupId: ctx.groupId, todoId: p.todoId, todo: { done: p.done }, idempotencyKey: key });
      if (r.ok) setTodos((cur) => cur.map((x) => (x.id === r.data.id ? r.data : x)));
      return r.ok ? { ok: true } : { ok: false, error: r.problem.detail ?? "Couldn't update this to-do.", retryable: r.problem.status >= 500 };
    },
    [ctx.campId, ctx.groupId],
  );
  const ticks = useQueuedTicks<TodoTick>(ctx.campId, ctx.groupId, "group_todo", send);

  async function tick(t: GroupTodo, done: boolean) {
    setTodos((cur) => cur.map((x) => (x.id === t.id ? { ...x, done } : x)));
    const payload: TodoTick = { scope: "group_todo", groupId: ctx.groupId, todoId: t.id, done };
    if (!ctx.online) return void ticks.queue("task_tick", payload);
    const r = await send(payload, newKey());
    if (!r.ok) {
      setTodos((cur) => cur.map((x) => (x.id === t.id ? { ...x, done: !done } : x)));
      toast.add({ title: r.error ?? "Couldn't update this to-do.", type: "error" });
    }
  }

  const shown = todos.filter((t) => (filter === "done" ? t.done : !t.done));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ToggleGroup variant="outline" aria-label="Show" value={[filter]} onValueChange={(v: string[]) => v[0] && setFilter(v[0] as typeof filter)}>
          <ToggleGroupItem value="open" className="h-11 px-3">
            Open
          </ToggleGroupItem>
          <ToggleGroupItem value="done" className="h-11 px-3">
            Done
          </ToggleGroupItem>
        </ToggleGroup>
        {!group.archived ? (
          <Button className="ms-auto h-11" disabled={!ctx.online} onClick={() => setEditing("new")}>
            <PlusIcon aria-hidden />
            New to-do
          </Button>
        ) : null}
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={ListChecksIcon} title={filter === "done" ? "Nothing done yet" : "No open to-dos"} description="Add tasks, assign them to members and set reminders." />
      ) : (
        <ul className="divide-y rounded-card border bg-card">
          {shown.map((t) => (
            <li key={t.id} className="flex items-start gap-3 p-3">
              <Checkbox
                id={`todo-${t.id}`}
                checked={t.done}
                disabled={group.archived}
                onCheckedChange={(c) => void tick(t, Boolean(c))}
                className="mt-1 size-5"
                aria-describedby={`todo-meta-${t.id}`}
              />
              <div className="min-w-0 flex-1">
                <label htmlFor={`todo-${t.id}`} className={t.done ? "text-muted-foreground line-through" : "font-medium"}>
                  {t.title}
                </label>
                <p id={`todo-meta-${t.id}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                  {t.assignee ? <span>{t.assignee.name}</span> : <span>Unassigned</span>}
                  {t.dueDate ? (
                    <span>
                      Due <DateText value={t.dueDate} format="date" timeZone={ctx.timeZone} />
                      {t.dueTime ? ` ${t.dueTime}` : ""}
                    </span>
                  ) : null}
                  {t.reminder !== "none" ? (
                    <span className="inline-flex items-center gap-1">
                      <BellIcon aria-hidden className="size-3.5" />
                      {reminderOptions.find((r) => r.value === t.reminder)?.label}
                    </span>
                  ) : null}
                  {t.overdue && !t.done ? <StatusBadge status="overdue" /> : null}
                  {ticks.queued[t.id] ? <PendingSyncBadge state={ticks.queued[t.id]!.state === "failed" ? "failed" : ticks.queued[t.id]!.state === "syncing" ? "syncing" : "queued"} /> : null}
                </p>
                {ticks.queued[t.id]?.error ? <p className="text-sm text-destructive">{ticks.queued[t.id]!.error}</p> : null}
              </div>
              {t.canEdit && !group.archived ? (
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${t.title}`} disabled={!ctx.online} />}>
                    <MoreHorizontalIcon aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setEditing(t)}>Edit</DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(t)}>
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {editing ? <TodoDialog ctx={ctx} todo={editing === "new" ? null : editing} members={members} onClose={() => setEditing(null)} onSaved={replace} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this to-do?"
        description={deleting?.title ?? ""}
        confirmLabel="Delete"
        tone="destructive"
        onConfirm={async () => {
          const r = await deleteTodoAction({ campId: ctx.campId, groupId: ctx.groupId, todoId: deleting!.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't delete it.", type: "error" });
            return false;
          }
          setTodos((cur) => cur.filter((x) => x.id !== deleting!.id));
          setDeleting(null);
        }}
      />
    </div>
  );
}

function TodoDialog({ ctx, todo, members, onClose, onSaved }: { ctx: Ctx; todo: GroupTodo | null; members: GroupMember[]; onClose: () => void; onSaved: (t: GroupTodo) => void }) {
  const form = useForm<TodoValues>({
    resolver: zodResolver(todoSchema),
    defaultValues: { title: todo?.title ?? "", assigneeId: todo?.assignee?.id ?? "", dueDate: todo?.dueDate ?? "", dueTime: todo?.dueTime ?? "", reminder: todo?.reminder ?? "none" },
  });
  const [error, setError] = useState<string | null>(null);
  const submit = form.handleSubmit(async (v) => {
    const payload = { title: v.title, assigneeId: v.assigneeId || undefined, dueDate: v.dueDate || undefined, dueTime: v.dueTime || undefined, reminder: v.dueDate ? v.reminder : "none" };
    const r = todo
      ? await updateTodoAction({ campId: ctx.campId, groupId: ctx.groupId, todoId: todo.id, todo: payload })
      : await createTodoAction({ campId: ctx.campId, groupId: ctx.groupId, todo: payload });
    if (!r.ok) return setError(r.problem.detail ?? "Couldn't save the to-do.");
    onSaved(r.data);
    toast.add({ title: todo ? "To-do updated" : "To-do added", type: "success" });
    onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={todo ? "Edit to-do" : "New to-do"}
      description="The assignee gets a notification, and a reminder if you set one."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton className="h-11" pending={form.formState.isSubmitting} disabled={!ctx.online} onClick={() => void submit()}>
            Save
          </SubmitButton>
        </>
      }
    >
      <form noValidate onSubmit={submit}>
        {error ? (
          <Alert variant="destructive" className="mb-4">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField name="title" control={form.control} label="Task" />
          <PersonField name="assigneeId" control={form.control} label="Assign to (optional)" people={members.map((m) => ({ id: m.person.id, name: m.person.name }))} />
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField name="dueDate" control={form.control} label="Due date (optional)" />
            <TimeField name="dueTime" control={form.control} label="Time (optional)" />
          </div>
          <SelectField name="reminder" control={form.control} label="Reminder" options={reminderOptions} description="Needs a due date." />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

// ---- Lists ----
function ListsPanel({ ctx, group, initial }: { ctx: Ctx; group: GroupDetail; initial: SharedList[] }) {
  const [lists, setLists] = useState(initial);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<SharedList["kind"]>("checklist");
  const [deleting, setDeleting] = useState<SharedList | null>(null);
  const [drafts, setDrafts] = useState<Record<string, { text: string; qty: string }>>({});
  const replace = (l: SharedList) => setLists((cur) => (cur.some((x) => x.id === l.id) ? cur.map((x) => (x.id === l.id ? l : x)) : [...cur, l]));
  const send = useCallback(
    async (p: ListTick, key: string) => {
      const r = await tickListItemAction({ campId: ctx.campId, groupId: ctx.groupId, listId: p.listId, itemId: p.itemId, checked: p.checked, idempotencyKey: key });
      if (r.ok) setLists((cur) => cur.map((x) => (x.id === r.data.id ? r.data : x)));
      return r.ok ? { ok: true } : { ok: false, error: r.problem.detail ?? "Couldn't update this item.", retryable: r.problem.status >= 500 };
    },
    [ctx.campId, ctx.groupId],
  );
  const ticks = useQueuedTicks<ListTick>(ctx.campId, ctx.groupId, "group_list", send);

  async function tick(l: SharedList, itemId: string, checked: boolean) {
    setLists((cur) => cur.map((x) => (x.id === l.id ? { ...x, items: x.items.map((i) => (i.id === itemId ? { ...i, checked } : i)) } : x)));
    const p: ListTick = { scope: "group_list", groupId: ctx.groupId, listId: l.id, itemId, checked };
    if (!ctx.online) return void ticks.queue("checklist_tick", p);
    const r = await send(p, newKey());
    if (!r.ok) toast.add({ title: r.error ?? "Couldn't update this item.", type: "error" });
  }

  async function add(l: SharedList) {
    const d = drafts[l.id];
    if (!d?.text.trim()) return;
    const r = await addListItemAction({ campId: ctx.campId, groupId: ctx.groupId, listId: l.id, text: d.text, quantity: d.qty || undefined });
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't add the item.", type: "error" });
    replace(r.data);
    setDrafts((cur) => ({ ...cur, [l.id]: { text: "", qty: "" } }));
  }

  return (
    <div className="space-y-4">
      {!group.archived ? (
        <Button className="h-11" disabled={!ctx.online} onClick={() => (setName(""), setKind("checklist"), setCreating(true))}>
          <PlusIcon aria-hidden />
          New list
        </Button>
      ) : null}
      {lists.length === 0 ? (
        <EmptyState icon={ShoppingCartIcon} title="No lists yet" description="Make a checklist for a trip or a shopping list for a party. Everyone can tick items off." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {lists.map((l) => {
            const done = l.items.filter((i) => i.checked).length;
            return (
              <SectionCard
                key={l.id}
                title={l.name}
                action={
                  <span className="flex items-center gap-2">
                    <Badge variant="outline">{l.kind === "shopping" ? "Shopping" : "Checklist"}</Badge>
                    {l.canDelete && !group.archived ? (
                      <Button variant="ghost" size="icon" className="size-11" aria-label={`Delete ${l.name}`} disabled={!ctx.online} onClick={() => setDeleting(l)}>
                        <Trash2Icon aria-hidden />
                      </Button>
                    ) : null}
                  </span>
                }
              >
                <p className="mb-2 text-sm text-muted-foreground">
                  {done} of {l.items.length} done
                </p>
                <ul className="divide-y">
                  {l.items.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 py-2">
                      <Checkbox id={`li-${i.id}`} checked={i.checked} disabled={group.archived} onCheckedChange={(c) => void tick(l, i.id, Boolean(c))} className="size-5" />
                      <label htmlFor={`li-${i.id}`} className={`min-w-0 flex-1 ${i.checked ? "text-muted-foreground line-through" : ""}`}>
                        {i.text}
                        {i.quantity ? <span className="ms-2 text-sm text-muted-foreground">× {i.quantity}</span> : null}
                        {i.checked && i.checkedBy ? <span className="ms-2 text-xs text-muted-foreground">({i.checkedBy})</span> : null}
                      </label>
                      {ticks.queued[i.id] ? <PendingSyncBadge state={ticks.queued[i.id]!.state === "failed" ? "failed" : ticks.queued[i.id]!.state === "syncing" ? "syncing" : "queued"} /> : null}
                      {i.canRemove && !group.archived ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-11"
                          aria-label={`Remove ${i.text}`}
                          disabled={!ctx.online}
                          onClick={async () => {
                            const r = await removeListItemAction({ campId: ctx.campId, groupId: ctx.groupId, listId: l.id, itemId: i.id });
                            if (r.ok) replace(r.data);
                            else toast.add({ title: r.problem.detail ?? "Couldn't remove it.", type: "error" });
                          }}
                        >
                          <Trash2Icon aria-hidden />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {!group.archived ? (
                  <form
                    noValidate
                    className="mt-3 flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void add(l);
                    }}
                  >
                    <Input
                      aria-label={`Add to ${l.name}`}
                      placeholder="Add an item"
                      value={drafts[l.id]?.text ?? ""}
                      onChange={(e) => setDrafts((cur) => ({ ...cur, [l.id]: { text: e.target.value, qty: cur[l.id]?.qty ?? "" } }))}
                      disabled={!ctx.online}
                      className="h-11 flex-1 text-base md:text-sm"
                    />
                    {l.kind === "shopping" ? (
                      <Input
                        aria-label="Quantity"
                        placeholder="Qty"
                        value={drafts[l.id]?.qty ?? ""}
                        onChange={(e) => setDrafts((cur) => ({ ...cur, [l.id]: { text: cur[l.id]?.text ?? "", qty: e.target.value } }))}
                        disabled={!ctx.online}
                        className="h-11 w-20 text-base md:text-sm"
                      />
                    ) : null}
                    <Button type="submit" variant="outline" className="h-11" disabled={!ctx.online || !drafts[l.id]?.text.trim()}>
                      Add
                    </Button>
                  </form>
                ) : null}
              </SectionCard>
            );
          })}
        </div>
      )}
      <ResponsiveDialog
        open={creating}
        onOpenChange={setCreating}
        title="New list"
        footer={
          <>
            <Button variant="outline" className="h-11" onClick={() => setCreating(false)}>
              Cancel
            </Button>
            <Button
              className="h-11"
              disabled={!name.trim() || !ctx.online}
              onClick={async () => {
                const r = await createListAction({ campId: ctx.campId, groupId: ctx.groupId, name, kind });
                if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't create the list.", type: "error" });
                replace(r.data);
                setCreating(false);
              }}
            >
              Create list
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input aria-label="List name" placeholder="Picnic checklist" value={name} onChange={(e) => setName(e.target.value)} className="h-11 text-base md:text-sm" />
          <ToggleGroup variant="outline" aria-label="List type" value={[kind]} onValueChange={(v: string[]) => v[0] && setKind(v[0] as SharedList["kind"])} className="w-full">
            <ToggleGroupItem value="checklist" className="h-11 flex-1">
              Checklist
            </ToggleGroupItem>
            <ToggleGroupItem value="shopping" className="h-11 flex-1">
              Shopping list
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </ResponsiveDialog>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete ${deleting?.name ?? "this list"}?`}
        description="Everyone loses the list and its items."
        confirmLabel="Delete list"
        tone="destructive"
        onConfirm={async () => {
          const r = await deleteListAction({ campId: ctx.campId, groupId: ctx.groupId, listId: deleting!.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't delete the list.", type: "error" });
            return false;
          }
          setLists((cur) => cur.filter((x) => x.id !== deleting!.id));
          setDeleting(null);
        }}
      />
    </div>
  );
}
