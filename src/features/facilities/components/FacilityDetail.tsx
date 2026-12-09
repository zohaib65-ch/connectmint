"use client";

import { z } from "zod";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useWatch } from "react-hook-form";
import { CalendarXIcon, ChevronLeftIcon, ChevronRightIcon, WifiOffIcon } from "lucide-react";
import { CheckboxField, SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { ComboboxField } from "@/components/forms/fields-choice";
import { DatePicker } from "@/components/forms/fields-advanced";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useOnline } from "@/hooks/use-online";
import type { Availability, AvailabilityDay, Facility, Slot } from "@/lib/api/domains/facilities/types";
import { cn } from "@/lib/utils";
import { DialogShell, FocusRefresh, OnlineOnlyPage, Unmapped, newKey, useDialogForm } from "../../common/client";
import { bookFacilityAction } from "../actions";
import {
  addDays,
  blockReasonLabel,
  durationText,
  equipmentStatusBadge,
  facilityTypeLabel,
  fmtDate,
  fromMin,
  mondayOf,
  ruleLines,
  slotStyle,
  toMin,
  WEEKDAYS,
} from "../labels";
import { BookingDetailDialog } from "./BookingParts";

type Ctx = { campId: string; base: string; timeZone: string; today: string; monday: string };

/** "Mon to Fri 08:00 to 22:00. Sat closed." from the weekly hours. */
function hoursSummary(f: Facility): string {
  const parts: string[] = [];
  let i = 0;
  while (i < 7) {
    const h = f.hours[i]!;
    let j = i;
    while (j + 1 < 7 && f.hours[j + 1]!.closed === h.closed && f.hours[j + 1]!.opens === h.opens && f.hours[j + 1]!.closes === h.closes)
      j += 1;
    const days = i === j ? WEEKDAYS[i]!.slice(0, 3) : `${WEEKDAYS[i]!.slice(0, 3)} to ${WEEKDAYS[j]!.slice(0, 3)}`;
    parts.push(h.closed ? `${days} closed` : `${days} ${h.opens} to ${h.closes}`);
    i = j + 1;
  }
  return parts.join(". ");
}

/** FAC-02: everything about one facility and its booking calendar. */
export function FacilityDetail({ ctx, facility: f, availability }: { ctx: Ctx; facility: Facility; availability: Availability }) {
  const router = useRouter();
  const [booking, setBooking] = useState<{ date?: string; start?: string } | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const closed = f.status === "closed_maintenance" || f.status === "inactive";
  const openDays = availability.days.filter((d) => d.open && d.slots.some((s) => s.state !== "closed"));
  const weekHref = (monday: string) => `${ctx.base}/facilities/${f.id}?week=${monday}`;

  const onSlot = (day: AvailabilityDay, s: Slot) => {
    if (s.state === "free" && f.booking.canBook) {
      router.refresh();
      setBooking({ date: day.date, start: s.start });
    } else if ((s.state === "mine" || f.canManage) && s.bookingId) setDetailId(s.bookingId);
  };

  return (
    <OnlineOnlyPage title="You're offline" description="Connect to see live availability and book.">
      <FocusRefresh />
      <div className="flex flex-col gap-4 pb-20 md:pb-0">
        {f.status === "limited" ? (
          <Alert className="bg-attention-soft">
            <AlertDescription className="text-foreground">
              Some equipment is out of service. Check the list before you book.
            </AlertDescription>
          </Alert>
        ) : null}
        {f.status === "closed_maintenance" ? (
          <Alert variant="destructive" className="bg-destructive-soft">
            <AlertTitle>Closed for maintenance{f.reopensOn ? ` until ${fmtDate(f.reopensOn)}` : ""}</AlertTitle>
            <AlertDescription className="text-foreground">{f.maintenanceNote}</AlertDescription>
          </Alert>
        ) : null}

        <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <SectionCard title="About this space">
              <div className="flex flex-col gap-3">
                {f.photoUrl ? (
                  <Image
                    src={f.photoUrl}
                    alt=""
                    width={720}
                    height={540}
                    unoptimized
                    className="aspect-[4/3] w-full rounded-control border object-cover"
                  />
                ) : null}
                {f.description ? <p className="text-sm">{f.description}</p> : null}
                <MetaList
                  items={[
                    { label: "Type", value: facilityTypeLabel[f.type] },
                    ...(f.location ? [{ label: "Location", value: f.location }] : []),
                    { label: "Capacity", value: `Up to ${f.capacity} people` },
                    { label: "Max guests per booking", value: <span className="tabular">{f.maxGuests}</span> },
                    { label: "Opening hours", value: hoursSummary(f) },
                    { label: "Requires approval", value: f.requiresApproval ? "Yes" : "No" },
                    {
                      label: "Cancellation cutoff",
                      value: f.rules.cancellationCutoffHours
                        ? `Up to ${durationText(f.rules.cancellationCutoffHours * 60)} before`
                        : "Any time before it starts",
                    },
                  ]}
                />
              </div>
            </SectionCard>
            <SectionCard title="Equipment">
              {f.equipment.length ? (
                <ItemGroup className="gap-2">
                  {f.equipment.map((e) => (
                    <Item key={e.id} variant="outline" size="sm">
                      <ItemContent className="gap-1">
                        <ItemTitle className="flex flex-wrap items-center gap-2">
                          {e.name}
                          <span className="text-sm font-normal text-muted-foreground tabular">x{e.quantity}</span>
                          <StatusBadge {...equipmentStatusBadge[e.status]} size="sm" />
                        </ItemTitle>
                        {e.note ? <ItemDescription className="line-clamp-none">{e.note}</ItemDescription> : null}
                      </ItemContent>
                    </Item>
                  ))}
                </ItemGroup>
              ) : (
                <p className="text-sm text-muted-foreground">No equipment is listed for this space.</p>
              )}
            </SectionCard>
            <SectionCard title="Booking rules">
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {ruleLines(f.rules).map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
              {f.rulesText ? <p className="mt-3 text-sm text-muted-foreground">{f.rulesText}</p> : null}
            </SectionCard>
            {f.upcomingBlocks.length ? (
              <SectionCard title="Blocked dates">
                <ul className="space-y-2 text-sm">
                  {f.upcomingBlocks.map((b) => (
                    <li key={`${b.startDate}-${b.from ?? ""}`}>
                      <span className="font-medium">
                        {b.startDate === b.endDate ? fmtDate(b.startDate) : `${fmtDate(b.startDate)} to ${fmtDate(b.endDate)}`}
                        {b.allDay ? ", all day" : `, ${b.from} to ${b.to}`}
                      </span>
                      <span className="block text-muted-foreground">{b.note ?? blockReasonLabel[b.reason]}</span>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            ) : null}
          </div>

          {closed ? null : (
            <section aria-label="Booking calendar" className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <ButtonLink
                  href={weekHref(addDays(ctx.monday, -7))}
                  variant="outline"
                  size="icon"
                  className="size-11"
                  aria-label="Previous week"
                >
                  <ChevronLeftIcon aria-hidden />
                </ButtonLink>
                <ButtonLink href={weekHref(mondayOf(ctx.today))} variant="outline" className="h-11">
                  Today
                </ButtonLink>
                <ButtonLink
                  href={weekHref(addDays(ctx.monday, 7))}
                  variant="outline"
                  size="icon"
                  className="size-11"
                  aria-label="Next week"
                >
                  <ChevronRightIcon aria-hidden />
                </ButtonLink>
                <div className="shrink-0">
                  <DatePicker
                    id="jump"
                    value={ctx.monday}
                    onChange={(v) => {
                      if (v) router.push(weekHref(mondayOf(v)));
                    }}
                    placeholder="Jump to a date"
                    className="w-auto min-w-48 whitespace-nowrap"
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {fmtDate(ctx.monday)} to {fmtDate(addDays(ctx.monday, 6))}
                </p>
                <span className="ml-auto hidden md:inline-flex">
                  <BookButton f={f} onBook={() => setBooking({})} />
                </span>
              </div>
              <Legend />
              {openDays.length === 0 ? (
                <EmptyState
                  icon={CalendarXIcon}
                  title="No bookable times this week"
                  description="The facility is closed or fully blocked. Try next week."
                  action={
                    <ButtonLink href={weekHref(addDays(ctx.monday, 7))} variant="outline">
                      Next week
                    </ButtonLink>
                  }
                />
              ) : (
                <>
                  <WeekGrid days={availability.days} manage={f.canManage} onSlot={onSlot} canBook={f.booking.canBook} />
                  <DayList days={availability.days} today={ctx.today} manage={f.canManage} onSlot={onSlot} canBook={f.booking.canBook} />
                </>
              )}
            </section>
          )}
        </div>

        {!closed ? (
          <div className="fixed inset-x-0 bottom-16 z-30 border-t bg-background p-3 md:hidden">
            <BookButton f={f} onBook={() => setBooking({})} full />
          </div>
        ) : null}
      </div>
      {booking ? (
        <BookingDialog ctx={ctx} facility={f} availability={availability} initial={booking} onClose={() => setBooking(null)} />
      ) : null}
      {detailId ? (
        <BookingDetailDialog campId={ctx.campId} bookingId={detailId} timeZone={ctx.timeZone} onClose={() => setDetailId(null)} />
      ) : null}
    </OnlineOnlyPage>
  );
}

function BookButton({ f, onBook, full }: { f: Facility; onBook: () => void; full?: boolean }) {
  // Managers who aren't residents never book; the button is hidden for them.
  if (!f.booking.eligible) return null;
  return (
    <span className={cn("inline-flex flex-col gap-1", full && "w-full")}>
      <Button className={cn("h-11", full && "w-full")} disabled={!f.booking.canBook} onClick={onBook}>
        Book a time
      </Button>
      {f.booking.blockedReason ? <span className="text-[13px] text-muted-foreground">{f.booking.blockedReason}</span> : null}
    </span>
  );
}

function Legend() {
  return (
    <ul aria-label="Slot key" className="flex flex-wrap gap-2 text-[13px]">
      {(Object.keys(slotStyle) as (keyof typeof slotStyle)[]).map((k) => (
        <li key={k} className={cn("rounded-control border px-2 py-1", slotStyle[k].className)}>
          {slotStyle[k].label}
        </li>
      ))}
    </ul>
  );
}

function SlotCell({
  day,
  s,
  manage,
  canBook,
  onSlot,
}: {
  day: AvailabilityDay;
  s: Slot;
  manage: boolean;
  canBook: boolean;
  onSlot: (d: AvailabilityDay, s: Slot) => void;
}) {
  const style = slotStyle[s.state];
  const actionable = (s.state === "free" && canBook) || ((s.state === "mine" || manage) && Boolean(s.bookingId));
  const body = (
    <>
      <span className="tabular">{s.start}</span>
      <span className="text-[12px]">{style.label}</span>
      {manage && s.booker ? (
        <span className="flex flex-wrap items-center gap-1 text-[12px]">
          {s.booker.name.split(" ")[0]} <HouseChip number={s.booker.houseNumber} className="h-5 text-[11px]" />
        </span>
      ) : null}
      {s.state === "blocked" && s.blockReason ? <span className="text-[12px]">{s.blockReason}</span> : null}
    </>
  );
  const cls = cn(
    "flex min-h-11 w-full flex-col items-start justify-center gap-0.5 rounded-control border px-2 py-1 text-left text-sm",
    style.className,
  );
  if (!actionable) return <div className={cls}>{body}</div>;
  return (
    <Button
      variant="ghost"
      className={cn(cls, "h-auto font-normal")}
      aria-label={`${fmtDate(day.date)} ${s.start} to ${s.end}, ${style.label}${s.state === "free" ? ". Book this time" : ". View booking"}`}
      onClick={() => onSlot(day, s)}
    >
      {body}
    </Button>
  );
}

/** Desktop: a 7-column week grid with a row per slot start, scrolling inside the card. */
function WeekGrid({
  days,
  manage,
  canBook,
  onSlot,
}: {
  days: AvailabilityDay[];
  manage: boolean;
  canBook: boolean;
  onSlot: (d: AvailabilityDay, s: Slot) => void;
}) {
  const starts = [...new Set(days.flatMap((d) => d.slots.map((s) => s.start)))].sort();
  return (
    <ScrollArea className="hidden h-[560px] rounded-card border bg-card md:block">
      <Table className="w-full min-w-[720px] table-fixed border-separate border-spacing-1 p-1">
        <TableCaption className="sr-only">Availability by day and time</TableCaption>
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow>
            {days.map((d) => (
              <TableHead key={d.date} scope="col" className="px-1 py-2 text-left text-sm font-medium">
                {fmtDate(d.date)}
                {!d.open ? <span className="block text-[12px] font-normal text-muted-foreground">Closed</span> : null}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {starts.map((t) => (
            <TableRow key={t}>
              {days.map((d) => {
                const s = d.slots.find((x) => x.start === t);
                return (
                  <TableCell key={d.date} className="align-top">
                    {s ? <SlotCell day={d} s={s} manage={manage} canBook={canBook} onSlot={onSlot} /> : null}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <ScrollBar orientation="horizontal" />
    </ScrollArea>
  );
}

/** Phones: a 7-day strip and the chosen day's slot list. */
function DayList({
  days,
  today,
  manage,
  canBook,
  onSlot,
}: {
  days: AvailabilityDay[];
  today: string;
  manage: boolean;
  canBook: boolean;
  onSlot: (d: AvailabilityDay, s: Slot) => void;
}) {
  const first = days.find((d) => d.date >= today && d.open)?.date ?? days[0]!.date;
  const [selected, setSelected] = useState(first);
  const day = days.find((d) => d.date === selected) ?? days[0]!;
  return (
    <div className="flex flex-col gap-3 md:hidden">
      <ScrollArea className="w-full">
        <ToggleGroup value={[selected]} onValueChange={(v) => v[0] && setSelected(v[0] as string)} aria-label="Day" className="w-max">
          {days.map((d) => (
            <ToggleGroupItem key={d.date} value={d.date} className="min-h-11 flex-col px-3 text-[13px]">
              {fmtDate(d.date)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
      {!day.open ? (
        <p className="text-sm text-muted-foreground">Closed on {fmtDate(day.date)}.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {day.slots.map((s) => (
            <li key={s.start}>
              <SlotCell day={day} s={s} manage={manage} canBook={canBook} onSlot={onSlot} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---- Booking dialog ---------------------------------------------------------------------------------------------

function BookingDialog({
  ctx,
  facility: f,
  availability,
  initial,
  onClose,
}: {
  ctx: Ctx;
  facility: Facility;
  availability: Availability;
  initial: { date?: string; start?: string };
  onClose: () => void;
}) {
  const router = useRouter();
  const online = useOnline();
  // One idempotency key per opening, reused for retries of this submission.
  const [key] = useState(newKey);
  const [conflict, setConflict] = useState<string | null>(null);
  const schema = useMemo(
    () =>
      z.object({
        date: z.string().min(1, "Pick a date."),
        start: z.string().min(1, "Pick a start time."),
        end: z
          .string()
          .min(
            1,
            `Bookings here run ${durationText(f.rules.minDurationMinutes)} to ${durationText(f.rules.maxDurationMinutes)}. Pick a different end time.`,
          ),
        guests: z
          .string()
          .regex(/^\d+$/, `Enter up to ${f.maxGuests} guests, the most this space allows.`)
          .refine((v) => Number(v) >= 1 && Number(v) <= f.maxGuests, `Enter up to ${f.maxGuests} guests, the most this space allows.`),
        purpose: z
          .string()
          .trim()
          .min(3, "Tell the camp what the booking is for, in up to 280 characters.")
          .max(280, "Tell the camp what the booking is for, in up to 280 characters."),
        equipmentIds: z.array(z.string()),
        eventId: z.string(),
        acceptRules: z.boolean().refine((v) => v, "Agree to the facility rules to book."),
      }),
    [f],
  );
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(schema, {
    date: initial.date ?? "",
    start: initial.start ?? "",
    end: initial.start ? fromMin(toMin(initial.start) + f.rules.minDurationMinutes) : "",
    guests: "",
    purpose: "",
    equipmentIds: [] as string[],
    eventId: "none",
    acceptRules: false,
  });
  const date = useWatch({ control: form.control, name: "date" }) as string;
  const start = useWatch({ control: form.control, name: "start" }) as string;
  const day = availability.days.find((d) => d.date === date);
  const dateOptions = availability.days
    .filter((d) => d.open && d.slots.some((s) => s.state === "free"))
    .map((d) => ({ value: d.date, label: fmtDate(d.date) }));
  const startOptions = (day?.slots ?? []).filter((s) => s.state === "free").map((s) => ({ value: s.start, label: s.start }));
  const endOptions = useMemo(() => {
    if (!day || !start) return [];
    const out: { value: string; label: string }[] = [];
    const idx = day.slots.findIndex((s) => s.start === start);
    let minutes = 0;
    for (let i = idx; i >= 0 && i < day.slots.length; i += 1) {
      const s = day.slots[i]!;
      if (s.state !== "free") break;
      minutes += availability.slotMinutes;
      if (minutes > f.rules.maxDurationMinutes) break;
      if (minutes >= f.rules.minDurationMinutes) out.push({ value: s.end, label: `${s.end} (${durationText(minutes)})` });
    }
    return out;
  }, [day, start, availability.slotMinutes, f.rules]);

  // When the calendar refetches after a conflict, clear times that are no longer free (other inputs are kept).
  useEffect(() => {
    if (start && !startOptions.some((o) => o.value === start)) {
      form.setValue("start", "");
      form.setValue("end", "");
    }
  }, [startOptions, start, form]);
  useEffect(() => {
    const end = form.getValues("end") as string;
    if (end && !endOptions.some((o) => o.value === end)) form.setValue("end", endOptions[0]?.value ?? "");
    if (!end && endOptions[0]) form.setValue("end", endOptions[0].value);
  }, [endOptions, form]);

  const submit = form.handleSubmit(async (v) => {
    setConflict(null);
    setAlert(null);
    const r = await bookFacilityAction({
      campId: ctx.campId,
      facilityId: f.id,
      key,
      date: v.date,
      start: v.start,
      end: v.end,
      guests: Number(v.guests),
      purpose: v.purpose,
      acceptRules: v.acceptRules,
      equipmentIds: v.equipmentIds,
      eventId: v.eventId === "none" ? undefined : v.eventId,
    });
    if (r.ok) {
      toast.add({ title: r.data.status === "confirmed" ? "Booking confirmed" : "Booking requested", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (r.problem.status === 409) {
      setConflict(r.problem.detail ?? "The calendar changed. Pick another time.");
      router.refresh();
    } else if (r.problem.status >= 500 || r.problem.status === 0)
      setAlert("We couldn't confirm your booking. Your slot isn't booked yet. Try again.");
    else if (r.problem.code === "booking_limit_reached")
      setConflict(r.problem.detail ?? "Your household has reached its booking limit here.");
    else fail(r.problem);
  });

  const equipmentOptions = f.equipment.map((e) => ({
    value: e.id,
    label: e.status === "available" ? e.name : `${e.name} (${e.status === "in_repair" ? "in repair" : "out of service"})`,
  }));
  const eventOptions = [
    { value: "none", label: "Not for a camp event" },
    ...f.linkableEvents.map((e) => ({ value: e.id, label: `${e.title}, ${fmtDate(e.date)}` })),
  ];

  return (
    <DialogShell
      title={`Book ${f.name}`}
      description={
        f.requiresApproval
          ? "A camp manager approves bookings here. The time is held for you while you wait."
          : "Bookings here are confirmed straight away."
      }
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel={f.requiresApproval ? "Send booking request" : "Confirm booking"}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {conflict ? (
          <Alert className="bg-attention-soft">
            <AlertTitle>That time isn&apos;t available</AlertTitle>
            <AlertDescription className="text-foreground">{conflict}</AlertDescription>
          </Alert>
        ) : null}
        {!online ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <WifiOffIcon aria-hidden className="size-4" /> You&apos;re offline. Connect to book.
          </p>
        ) : null}
        <SelectField
          name="date"
          control={c}
          label="Date"
          options={dateOptions}
          placeholder="Pick a date"
          description="Dates in the week you're viewing. Use the calendar to see other weeks."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField name="start" control={c} label="Start time" options={startOptions} placeholder="Pick a start time" />
          <SelectField name="end" control={c} label="End time" options={endOptions} placeholder="Pick an end time" />
        </div>
        <TextField
          name="guests"
          control={c}
          label="Guests"
          inputMode="numeric"
          description={`Up to ${f.maxGuests} people, including you.`}
          placeholder={`1 to ${f.maxGuests}`}
        />
        <TextareaField name="purpose" control={c} label="Purpose" placeholder="For example: birthday party for 20 children" />
        {equipmentOptions.length ? (
          <ComboboxField
            name="equipmentIds"
            control={c}
            label="Equipment you'll use"
            options={equipmentOptions}
            multiple
            placeholder="Search equipment"
            description="Information for the camp. Equipment isn't reserved separately."
          />
        ) : null}
        <SelectField
          name="eventId"
          control={c}
          label="Linked event"
          options={eventOptions}
          description="Link the booking to a published camp event, if it's for one."
        />
        <CheckboxField name="acceptRules" control={c} label="I agree to the facility rules" description={f.rulesText || undefined} />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
