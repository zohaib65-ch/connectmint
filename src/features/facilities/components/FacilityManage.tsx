"use client";

import { z } from "zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { BuildingIcon, CalendarOffIcon, InboxIcon, ListIcon, MoreVerticalIcon, PlusIcon } from "lucide-react";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { ComboboxField } from "@/components/forms/fields-choice";
import { DateField, DatePicker, TimeField } from "@/components/forms/fields-advanced";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ItemGroup } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { PlainSelect } from "@/features/bus/components/BusClient";
import type { Block, FacilitySummary, ManagedBooking } from "@/lib/api/domains/facilities/types";
import { FilterField } from "../../common/FilterField";
import { DialogShell, FocusRefresh, OnlineOnlyPage, Unmapped, newKey, problemText, useAction, useDialogForm } from "../../common/client";
import { cancelBookingAction, createBlockAction, createFacilityAction, decideBookingAction, deleteBlockAction, previewBlockAction } from "../actions";
import { blockReasonLabel, blockReasonOptions, bookingStatusBadge, facilityTypeOptions, fmtDate, fmtInstant } from "../labels";
import { whenText } from "./BookingParts";
import { FacilityRow } from "./FacilityDirectory";

type Tab = "approvals" | "bookings" | "facilities" | "blocks";
type Ctx = { campId: string; base: string; timeZone: string; today: string };

const STATUS_FILTER = [
  { value: "confirmed", label: "Confirmed" },
  { value: "pending_approval", label: "Pending approval" },
  { value: "declined", label: "Declined" },
  { value: "cancelled", label: "Cancelled" },
  { value: "all", label: "All, including past" },
];

/** FAC-04: approvals, all bookings, the facility list and blocked dates. */
export function FacilityManage({
  ctx,
  tab,
  approvals,
  bookings,
  facilities,
  blocks,
  filtered,
}: {
  ctx: Ctx;
  tab: Tab;
  approvals: ManagedBooking[];
  bookings: ManagedBooking[];
  facilities: FacilitySummary[];
  blocks: Block[];
  filtered: boolean;
}) {
  const [decide, setDecide] = useState<{ b: ManagedBooking; decision: "approve" | "decline" } | null>(null);
  const [cancel, setCancel] = useState<ManagedBooking | null>(null);
  const [dialog, setDialog] = useState<"facility" | "block" | null>(null);
  const href = (t: Tab) => `${ctx.base}/facilities/manage${t === "approvals" ? "" : `?tab=${t}`}`;
  const tabs = [
    { id: "approvals", label: "Approvals", href: href("approvals"), count: approvals.length },
    { id: "bookings", label: "Bookings", href: href("bookings") },
    { id: "facilities", label: "Facilities", href: href("facilities") },
    { id: "blocks", label: "Blocked dates", href: href("blocks") },
  ];
  const facilityOptions = facilities.map((f) => ({ value: f.id, label: f.name }));

  const bookingCell = (b: ManagedBooking) => (
    <span className="flex flex-col">
      <span className="font-medium">{b.facility.name}</span>
      <span className="text-sm text-muted-foreground tabular">{whenText(b)}</span>
    </span>
  );
  const bookerCell = (b: ManagedBooking) => (
    <span className="flex flex-wrap items-center gap-1.5">
      {b.booker.name}
      <HouseChip number={b.booker.houseNumber} />
    </span>
  );

  const approvalColumns: DataColumn<ManagedBooking>[] = [
    { id: "when", header: "Facility and time", cell: bookingCell },
    { id: "booker", header: "Booked by", cell: bookerCell },
    { id: "guests", header: "Guests", align: "end", cell: (b) => <span className="tabular">{b.guests}</span> },
    { id: "purpose", header: "Purpose", cell: (b) => b.purpose },
    { id: "requested", header: "Requested", cell: (b) => <DateText value={b.createdAt} format="datetime" timeZone={ctx.timeZone} /> },
    {
      id: "expiry",
      header: "Expires",
      cell: (b) => (
        <span className="flex flex-col gap-1">
          {b.expiresAt ? fmtInstant(b.expiresAt, ctx.timeZone) : "No expiry"}
          {b.overlapsPending ? <span className="text-[13px] text-attention-foreground">Overlaps another request</span> : null}
        </span>
      ),
    },
    {
      id: "actions",
      header: <span className="sr-only">Decision</span>,
      align: "end",
      cell: (b) => (
        <span className="inline-flex gap-2">
          <Button className="h-11" onClick={() => setDecide({ b, decision: "approve" })}>
            Approve
          </Button>
          <Button variant="outline" className="h-11" onClick={() => setDecide({ b, decision: "decline" })}>
            Decline
          </Button>
        </span>
      ),
    },
  ];

  const bookingColumns: DataColumn<ManagedBooking>[] = [
    { id: "when", header: "Facility and time", cell: bookingCell },
    { id: "booker", header: "Booked by", cell: bookerCell },
    { id: "guests", header: "Guests", align: "end", cell: (b) => <span className="tabular">{b.guests}</span> },
    { id: "status", header: "Status", cell: (b) => <StatusBadge {...bookingStatusBadge[b.status]} size="sm" /> },
    {
      id: "menu",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (b) =>
        ["confirmed", "pending_approval"].includes(b.status) ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${b.facility.name}, ${whenText(b)}`} />}>
              <MoreVerticalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem render={<Link href={`${ctx.base}/facilities/${b.facility.id}?week=${b.date}`} />}>View in calendar</DropdownMenuItem>
              <DropdownMenuItem className="text-destructive" onClick={() => setCancel(b)}>
                Cancel booking
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null,
    },
  ];

  const blockColumns: DataColumn<Block>[] = [
    { id: "facilities", header: "Facilities", cell: (b) => b.facilities.map((f) => f.name).join(", ") },
    {
      id: "dates",
      header: "Dates",
      cell: (b) => (
        <span className="tabular">
          {b.startDate === b.endDate ? fmtDate(b.startDate) : `${fmtDate(b.startDate)} to ${fmtDate(b.endDate)}`}
          {b.allDay ? ", all day" : `, ${b.from} to ${b.to}`}
        </span>
      ),
    },
    { id: "reason", header: "Reason", cell: (b) => blockReasonLabel[b.reason] },
    { id: "note", header: "Note", hideOnMobile: true, cell: (b) => b.note ?? "" },
    { id: "by", header: "Created by", hideOnMobile: true, cell: (b) => b.createdBy.name },
    { id: "remove", header: <span className="sr-only">Remove</span>, align: "end", cell: (b) => <RemoveBlock ctx={ctx} block={b} /> },
  ];

  return (
    <OnlineOnlyPage title="You're offline" description="Connect to manage facilities and approve bookings.">
      <FocusRefresh everyMs={tab === "approvals" ? 60_000 : undefined} />
      <OfflineBanner />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <NavTabs label="Facility management" tabs={tabs} active={tab} scroll />
          <Button className="h-11" onClick={() => setDialog("facility")}>
            <PlusIcon aria-hidden />
            Add facility
          </Button>
        </div>

        {tab === "approvals" ? (
          <DataTable
            columns={approvalColumns}
            rows={approvals}
            getRowId={(b) => b.id}
            caption="Booking requests waiting for approval"
            empty={<EmptyState icon={InboxIcon} title="Booking requests show here" description="Nothing is waiting for approval." />}
            mobileRow={(b) => (
              <div className="flex w-full flex-col gap-2 py-2">
                {bookingCell(b)}
                {bookerCell(b)}
                <p className="text-sm">{b.purpose}</p>
                <p className="text-[13px] text-muted-foreground">
                  {b.guests} guests. {b.expiresAt ? `Expires ${fmtInstant(b.expiresAt, ctx.timeZone)}` : ""}
                </p>
                {b.overlapsPending ? <p className="text-[13px] text-attention-foreground">Overlaps another request</p> : null}
                <Button className="h-11 w-full" onClick={() => setDecide({ b, decision: "approve" })}>
                  Approve
                </Button>
                <Button variant="outline" className="h-11 w-full" onClick={() => setDecide({ b, decision: "decline" })}>
                  Decline
                </Button>
              </div>
            )}
          />
        ) : null}

        {tab === "bookings" ? (
          <>
            <div className="flex justify-end">
              <FilterSheet keys={["facilityId", "status", "from", "to"]} title="Filters">
                {(d, set) => (
                  <>
                    <PlainSelect id="m-fac" label="Facility" value={d.facilityId ?? ""} onChange={(v) => set("facilityId", v)} options={facilityOptions} placeholder="All facilities" />
                    <PlainSelect id="m-status" label="Status" value={d.status ?? ""} onChange={(v) => set("status", v)} options={STATUS_FILTER} placeholder="Upcoming" />
                    <FilterField id="m-from" label="From">
                      <DatePicker id="m-from" value={d.from} onChange={(v) => set("from", v)} clearable />
                    </FilterField>
                    <FilterField id="m-to" label="To">
                      <DatePicker id="m-to" value={d.to} onChange={(v) => set("to", v)} clearable />
                    </FilterField>
                  </>
                )}
              </FilterSheet>
            </div>
            <DataTable
              columns={bookingColumns}
              rows={bookings}
              getRowId={(b) => b.id}
              caption="Bookings"
              empty={
                <EmptyState
                  icon={ListIcon}
                  title="Bookings show here"
                  description="No bookings match these filters."
                  action={filtered ? <ButtonLink href={href("bookings")} variant="outline">Clear filters</ButtonLink> : undefined}
                />
              }
            />
          </>
        ) : null}

        {tab === "facilities" ? (
          facilities.length ? (
            <ItemGroup className="gap-3">
              {facilities.map((f) => (
                <FacilityRow key={f.id} f={f} href={`${ctx.base}/facilities/manage?tab=facilities&facility=${f.id}`} />
              ))}
            </ItemGroup>
          ) : (
            <EmptyState icon={BuildingIcon} title="Facilities show here" description="You haven't added any yet." action={<Button onClick={() => setDialog("facility")}>Add facility</Button>} />
          )
        ) : null}

        {tab === "blocks" ? (
          <>
            <div className="flex justify-end">
              <Button variant="outline" className="h-11" onClick={() => setDialog("block")}>
                <CalendarOffIcon aria-hidden />
                Block dates
              </Button>
            </div>
            <DataTable
              columns={blockColumns}
              rows={blocks}
              getRowId={(b) => b.id}
              caption="Blocked dates"
              empty={<EmptyState icon={CalendarOffIcon} title="Blocked dates show here" description="No upcoming dates are blocked." action={<Button onClick={() => setDialog("block")}>Block dates</Button>} />}
            />
          </>
        ) : null}
      </div>

      {decide ? <DecisionDialog ctx={ctx} booking={decide.b} decision={decide.decision} onClose={() => setDecide(null)} /> : null}
      {cancel ? <ManagerCancelDialog ctx={ctx} booking={cancel} onClose={() => setCancel(null)} /> : null}
      {dialog === "facility" ? <AddFacilityDialog ctx={ctx} onClose={() => setDialog(null)} /> : null}
      {dialog === "block" ? <BlockDatesDialog ctx={ctx} facilities={facilityOptions} onClose={() => setDialog(null)} /> : null}
    </OnlineOnlyPage>
  );
}

function RemoveBlock({ ctx, block }: { ctx: Ctx; block: Block }) {
  const { exec } = useAction();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" className="h-11 text-destructive">
          Remove block
        </Button>
      }
      title="Remove this block?"
      description="The dates become bookable again. Cancelled bookings are not restored."
      confirmLabel="Remove block"
      tone="destructive"
      onConfirm={async () => {
        await exec("remove", () => deleteBlockAction({ campId: ctx.campId, blockId: block.id }), { success: "Block removed" });
      }}
    />
  );
}

const decisionSchema = (decline: boolean) =>
  z.object({
    reason: decline ? z.string().trim().min(5, "Tell the household why, in 5 to 500 characters.").max(500, "Tell the household why, in 5 to 500 characters.") : z.string().max(500),
    note: z.string().trim().max(500, "Keep the note under 500 characters."),
  });

/** Approve (optional note) or decline (reason required); 409 already_decided / slot_taken refetch the queue. */
function DecisionDialog({ ctx, booking: b, decision, onClose }: { ctx: Ctx; booking: ManagedBooking; decision: "approve" | "decline"; onClose: () => void }) {
  const router = useRouter();
  const [key] = useState(newKey);
  const decline = decision === "decline";
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(decisionSchema(decline), { reason: "", note: "" });
  const submit = form.handleSubmit(async (v) => {
    const r = await decideBookingAction({ campId: ctx.campId, bookingId: b.id, version: b.version, key, decision, reason: decline ? v.reason : undefined, note: decline ? undefined : v.note || undefined });
    if (r.ok) {
      toast.add({ title: decline ? "Booking declined" : "Booking approved", type: "success" });
      onClose();
      router.refresh();
    } else if (r.problem.status === 409 || r.problem.status === 412) {
      setAlert(problemText(r.problem));
      router.refresh();
    } else fail(r.problem);
  });
  return (
    <DialogShell
      title={decline ? "Decline booking" : "Approve booking"}
      description={`${b.facility.name}, ${whenText(b)}. ${b.booker.name}, House ${b.booker.houseNumber}. ${b.guests} guests: ${b.purpose}`}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel={decline ? "Decline booking" : "Approve booking"}
      destructive={decline}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {decline ? (
          <TextareaField name="reason" control={c} label="Reason" description="The household sees this." placeholder="For example: the hall is reserved for a camp event that day" />
        ) : (
          <TextareaField name="note" control={c} label="Note to the household (optional)" placeholder="For example: the key is at the clubhouse desk" />
        )}
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

function ManagerCancelDialog({ ctx, booking: b, onClose }: { ctx: Ctx; booking: ManagedBooking; onClose: () => void }) {
  const router = useRouter();
  const [key] = useState(newKey);
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(
    z.object({ reason: z.string().trim().min(5, "Tell the household why you're cancelling.").max(500, "Keep the reason under 500 characters.") }),
    { reason: "" },
  );
  const submit = form.handleSubmit(async (v) => {
    const r = await cancelBookingAction({ campId: ctx.campId, bookingId: b.id, version: b.version, key, reason: v.reason });
    if (r.ok) {
      toast.add({ title: "Booking cancelled. The household was notified.", type: "success" });
      onClose();
      router.refresh();
    } else if (r.problem.status === 409 || r.problem.status === 412) {
      setAlert(problemText(r.problem));
      router.refresh();
    } else fail(r.problem);
  });
  return (
    <DialogShell title="Cancel booking" description={`${b.facility.name}, ${whenText(b)}. ${b.booker.name}, House ${b.booker.houseNumber}.`} onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Cancel booking" destructive>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextareaField name="reason" control={c} label="Reason" description="Sent to the household." placeholder="For example: the court needs urgent repairs" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

function AddFacilityDialog({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
  const router = useRouter();
  const { formId, form, alert, fail, c } = useDialogForm(
    z.object({
      name: z.string().trim().min(2, "Enter a name between 2 and 80 characters.").max(80, "Enter a name between 2 and 80 characters."),
      type: z.string().min(1, "Pick a facility type."),
      capacity: z.string().regex(/^\d{1,4}$/, "Enter capacity as a whole number of people.").refine((v) => Number(v) >= 1 && Number(v) <= 1000, "Enter capacity as a whole number of people."),
    }),
    { name: "", type: "", capacity: "" },
  );
  const submit = form.handleSubmit(async (v) => {
    const r = await createFacilityAction({ campId: ctx.campId, name: v.name, type: v.type, capacity: Number(v.capacity) });
    if (r.ok) {
      toast.add({ title: "Facility created. Add hours and rules, then open it for booking.", type: "success" });
      router.push(`${ctx.base}/facilities/manage?tab=facilities&facility=${r.data.id}`);
    } else fail(r.problem);
  });
  return (
    <DialogShell title="Add facility" description="It starts as a draft. Residents see it once you open it for booking." onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Create facility">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="name" control={c} label="Name" placeholder="For example: Tennis court 2" />
        <SelectField name="type" control={c} label="Type" options={facilityTypeOptions} placeholder="Pick a type" />
        <TextField name="capacity" control={c} label="Capacity" inputMode="numeric" placeholder="Number of people" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

const blockSchema = (today: string) =>
  z
    .object({
      facilityIds: z.array(z.string()).min(1, "Pick at least one facility."),
      startDate: z.string().min(1, "Pick a start date from today and an end date on or after it."),
      endDate: z.string().min(1, "Pick a start date from today and an end date on or after it."),
      allDay: z.boolean(),
      from: z.string(),
      to: z.string(),
      reason: z.string().min(1, "Pick a reason."),
      note: z.string().trim().max(280, "Describe the reason in up to 280 characters."),
      message: z.string().trim().max(500, "Keep the message under 500 characters."),
    })
    .refine((v) => !v.startDate || v.startDate >= today, { path: ["startDate"], message: "Pick a start date from today and an end date on or after it." })
    .refine((v) => !v.endDate || !v.startDate || v.endDate >= v.startDate, { path: ["endDate"], message: "Pick a start date from today and an end date on or after it." })
    .refine((v) => v.allDay || (v.from && v.to && v.to > v.from), { path: ["to"], message: "End time must be after the start time." })
    .refine((v) => v.reason !== "other" || v.note.length > 0, { path: ["note"], message: "Describe the reason in up to 280 characters." });

/** Two steps: the block form, then the bookings it would cancel (with a message to those households). */
function BlockDatesDialog({ ctx, facilities, onClose }: { ctx: Ctx; facilities: { value: string; label: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [key] = useState(newKey);
  const [step, setStep] = useState<1 | 2>(1);
  const [affected, setAffected] = useState<ManagedBooking[]>([]);
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(blockSchema(ctx.today), {
    facilityIds: [] as string[],
    startDate: "",
    endDate: "",
    allDay: true,
    from: "",
    to: "",
    reason: "",
    note: "",
    message: "",
  });
  const allDay = useWatch({ control: form.control, name: "allDay" }) as boolean;
  const range = (v: { facilityIds: string[]; startDate: string; endDate: string; allDay: boolean; from: string; to: string }) => ({
    campId: ctx.campId,
    facilityIds: v.facilityIds,
    startDate: v.startDate,
    endDate: v.endDate,
    allDay: v.allDay,
    from: v.allDay ? undefined : v.from,
    to: v.allDay ? undefined : v.to,
  });
  const submit = form.handleSubmit(async (v) => {
    setAlert(null);
    if (step === 1) {
      const r = await previewBlockAction(range(v));
      if (!r.ok) return fail(r.problem);
      setAffected(r.data.affectedBookings);
      setStep(2);
      return;
    }
    const r = await createBlockAction({
      ...range(v),
      key,
      reason: v.reason,
      note: v.note || undefined,
      messageToAffected: v.message || undefined,
      cancelAffected: affected.length > 0,
      previewedBookingIds: affected.map((b) => b.id),
    });
    if (r.ok) {
      toast.add({ title: r.data.cancelledBookings ? `Dates blocked. ${r.data.cancelledBookings} bookings cancelled.` : "Dates blocked", type: "success" });
      onClose();
      router.refresh();
    } else if (r.problem.code === "bookings_affected") {
      setAffected((r.problem.current as { affectedBookings: ManagedBooking[] }).affectedBookings);
      setAlert("A booking was made while you were reviewing. Check the updated list.");
    } else fail(r.problem);
  });
  const n = affected.length;
  return (
    <DialogShell
      title="Block dates"
      description={step === 1 ? "Residents can't book blocked times. We check which bookings would be cancelled before you confirm." : n ? `${n} ${n === 1 ? "booking" : "bookings"} will be cancelled and the households told why.` : "No bookings fall in this time."}
      onClose={onClose}
      formId={formId}
      pending={form.formState.isSubmitting}
      submitLabel={step === 1 ? "Check bookings" : n ? `Block dates and cancel ${n} ${n === 1 ? "booking" : "bookings"}` : "Block dates"}
      destructive={step === 2 && n > 0}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className={step === 1 ? "contents" : "hidden"}>
          <ComboboxField name="facilityIds" control={c} label="Facilities" options={facilities} multiple placeholder="Search facilities" />
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField name="startDate" control={c} label="From date" disabled={(d) => d < new Date(`${ctx.today}T00:00:00`)} />
            <DateField name="endDate" control={c} label="To date" disabled={(d) => d < new Date(`${ctx.today}T00:00:00`)} />
          </div>
          <SwitchField name="allDay" control={c} label="All day" />
          {!allDay ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <TimeField name="from" control={c} label="From" />
              <TimeField name="to" control={c} label="To" />
            </div>
          ) : null}
          <SelectField name="reason" control={c} label="Reason" options={blockReasonOptions} placeholder="Pick a reason" />
          <TextareaField name="note" control={c} label="Note" description="Required when the reason is Other. Residents see it on the calendar." placeholder="For example: pool filter cleaning" />
        </div>
        {step === 2 ? (
          <>
            {n ? (
              <ul className="divide-y rounded-card border">
                {affected.map((b) => (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>
                      <span className="font-medium">{b.facility.name}</span>
                      <span className="block text-muted-foreground tabular">{whenText(b)}</span>
                    </span>
                    <span className="flex items-center gap-2">
                      <HouseChip number={b.booker.houseNumber} />
                      <StatusBadge {...bookingStatusBadge[b.status]} size="sm" />
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {n ? <TextareaField name="message" control={c} label="Message to affected households (optional)" placeholder="For example: sorry, the pool needs urgent repairs" /> : null}
            <Button type="button" variant="outline" className="h-11 self-start" onClick={() => setStep(1)}>
              Change dates
            </Button>
          </>
        ) : null}
        {alert ? (
          <Alert className="bg-attention-soft">
            <AlertDescription className="text-foreground">{alert}</AlertDescription>
          </Alert>
        ) : null}
      </form>
    </DialogShell>
  );
}
