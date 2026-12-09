"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MoreVerticalIcon } from "lucide-react";
import { ApprovalTimeline, type Stage } from "@/components/shared/data/timelines";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useOnline } from "@/hooks/use-online";
import type { Booking, BookingDetail } from "@/lib/api/domains/facilities/types";
import { formatInZone } from "@/lib/format/date";
import { problemText, useAction, useIdempotencyKey } from "../../common/client";
import { bookingDetailAction, cancelBookingAction } from "../actions";
import { bookingStatusBadge, fmtDate, fmtInstant } from "../labels";

const CANCELLABLE = ["confirmed", "pending_approval"];

export const whenText = (b: Pick<Booking, "date" | "start" | "end">) => `${fmtDate(b.date)}, ${b.start} to ${b.end}`;

/** Why Cancel is disabled for this booking, or null. */
export function cancelBlocked(b: Booking, timeZone: string, now: number): string | null {
  if (!CANCELLABLE.includes(b.status)) return null;
  if (new Date(b.cancellableUntil).getTime() < now)
    return `The cancellation cutoff passed on ${fmtInstant(b.cancellableUntil, timeZone)}. Contact your camp admin to cancel.`;
  return null;
}

/** Cancel with ConfirmDialog; If-Match plus an idempotency key per opening. 409/412 refetch with the reason. */
export function CancelBookingDialog({
  campId,
  booking,
  open,
  onOpenChange,
  onDone,
  onConflict,
}: {
  campId: string;
  booking: Booking;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onDone?: () => void;
  onConflict?: (text: string) => void;
}) {
  const { exec } = useAction();
  const key = useIdempotencyKey(open);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Cancel this booking?"
      description={`${booking.facility.name}, ${whenText(booking)}. The time becomes free for other residents.`}
      confirmLabel="Cancel booking"
      cancelLabel="Keep booking"
      tone="destructive"
      onConfirm={async () => {
        const r = await exec("cancel", () => cancelBookingAction({ campId, bookingId: booking.id, version: booking.version, key }), {
          success: "Booking cancelled",
          onProblem: (p) => {
            const text = p.status === 412 ? "This booking changed a moment ago. Check its status." : problemText(p);
            onConflict?.(text);
            return Boolean(onConflict);
          },
        });
        if (r.ok) onDone?.();
        return true;
      }}
    />
  );
}

function stagesOf(d: BookingDetail): Stage[] {
  const label: Record<string, string> = {
    requested: "Requested",
    confirmed: "Approved",
    declined: "Declined",
    cancelled: "Cancelled",
    cancelled_by_camp: "Cancelled by camp",
    expired: "Expired without a decision",
    completed: "Completed",
    pending_approval: "Waiting for approval",
  };
  const stages: Stage[] = d.history.map((h, i) => ({
    id: `${h.status}-${i}`,
    label: label[h.status] ?? h.status,
    state: ["declined", "cancelled", "cancelled_by_camp", "expired"].includes(h.status) ? "rejected" : "done",
    actor: h.actor?.name,
    at: h.at,
    comment: h.reason,
  }));
  if (d.status === "pending_approval") stages.push({ id: "decision", label: "Camp decision", state: "current" });
  return stages;
}

/** Booking details, status history and the cancel action (FAC-02 "Yours" slot, FAC-03 row tap). */
export function BookingDetailDialog({ campId, bookingId, timeZone, onClose }: { campId: string; bookingId: string; timeZone: string; onClose: () => void }) {
  const online = useOnline();
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  useEffect(() => {
    let live = true;
    void bookingDetailAction({ campId, bookingId }).then((r) => {
      if (!live) return;
      if (r.ok) setDetail(r.data);
      else setError(r.problem.status === 404 ? "This booking isn't available. It may have been removed." : problemText(r.problem));
    });
    return () => {
      live = false;
    };
  }, [campId, bookingId]);
  const blocked = detail ? cancelBlocked(detail, timeZone, now) : null;
  const canCancel = detail && CANCELLABLE.includes(detail.status);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={detail ? detail.facility.name : "Booking"}
      description={detail ? whenText(detail) : undefined}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose}>
            Close
          </Button>
          {canCancel ? (
            <span className="inline-flex flex-col gap-1">
              <Button variant="destructive" className="h-11" disabled={Boolean(blocked) || !online} onClick={() => setCancelOpen(true)}>
                Cancel booking
              </Button>
              {!online ? <span className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to cancel a booking.</span> : null}
            </span>
          ) : null}
        </>
      }
    >
      {error ? (
        <Alert variant="destructive" className="bg-destructive-soft">
          <AlertDescription className="text-foreground">{error}</AlertDescription>
        </Alert>
      ) : !detail ? (
        <div className="space-y-3" role="status" aria-label="Loading booking">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {alert ? (
            <Alert className="bg-attention-soft">
              <AlertDescription className="text-foreground">{alert}</AlertDescription>
            </Alert>
          ) : null}
          <StatusBadge {...bookingStatusBadge[detail.status]} />
          <MetaList
            items={[
              { label: "Facility", value: detail.facility.name },
              { label: "Date and time", value: whenText(detail) },
              { label: "Guests", value: <span className="tabular">{detail.guests}</span> },
              { label: "Purpose", value: detail.purpose },
              ...(detail.equipment.length ? [{ label: "Equipment", value: detail.equipment.map((e) => e.name).join(", ") }] : []),
              ...(detail.event ? [{ label: "For event", value: detail.event.title }] : []),
              { label: "Booked by", value: detail.bookedBy.name },
              { label: "Booked on", value: <DateText value={detail.createdAt} format="date" timeZone={timeZone} /> },
              ...(detail.reason ? [{ label: "Reason", value: detail.reason }] : []),
            ]}
          />
          {canCancel ? (
            <p className="text-sm text-muted-foreground">{blocked ?? `You can cancel until ${fmtInstant(detail.cancellableUntil, timeZone)}.`}</p>
          ) : null}
          <div>
            <h3 className="mb-2 text-sm font-semibold">Status history</h3>
            <ApprovalTimeline stages={stagesOf(detail)} timeZone={timeZone} />
          </div>
          <CancelBookingDialog
            campId={campId}
            booking={detail}
            open={cancelOpen}
            onOpenChange={setCancelOpen}
            onDone={onClose}
            onConflict={(t) => {
              setAlert(t);
              void bookingDetailAction({ campId, bookingId }).then((r) => r.ok && setDetail(r.data));
            }}
          />
        </div>
      )}
    </ResponsiveDialog>
  );
}

/** FAC-03 row: facility, time, status, guests, who booked it, the reason; actions inline (desktop) or in a menu. */
export function BookingRow({
  b,
  timeZone,
  viewerId,
  facilityHref,
  now,
  onOpen,
  onCancel,
}: {
  b: Booking;
  timeZone: string;
  viewerId: string;
  facilityHref: string;
  now: number;
  onOpen: () => void;
  onCancel: () => void;
}) {
  const online = useOnline();
  const cancellable = CANCELLABLE.includes(b.status);
  const blocked = cancelBlocked(b, timeZone, now);
  return (
    <Item variant="outline" className="bg-card">
      <ItemContent className="min-w-0 gap-1">
        <ItemTitle className="flex flex-wrap items-center gap-2">
          <Button variant="link" className="h-auto p-0 text-base font-medium" onClick={onOpen}>
            {b.facility.name}
          </Button>
          <StatusBadge {...bookingStatusBadge[b.status]} size="sm" />
        </ItemTitle>
        <ItemDescription className="line-clamp-none">
          <time dateTime={b.startsAt} className="tabular">
            {formatInZone(b.startsAt, "date", timeZone)}, {b.start} to {b.end}
          </time>
        </ItemDescription>
        <p className="text-sm text-muted-foreground">
          {b.guests} {b.guests === 1 ? "guest" : "guests"}
          {b.bookedBy.id !== viewerId ? `. Booked by ${b.bookedBy.name.split(" ")[0]}` : ""}
        </p>
        {b.reason ? <p className="text-sm">{b.reason}</p> : null}
        {cancellable && blocked ? <p className="text-[13px] text-muted-foreground">{blocked}</p> : null}
      </ItemContent>
      <ItemActions>
        {cancellable ? (
          <Button variant="ghost" className="hidden h-11 text-destructive md:inline-flex" disabled={Boolean(blocked) || !online} onClick={onCancel}>
            Cancel booking
          </Button>
        ) : null}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${b.facility.name}, ${whenText(b)}`} />}>
            <MoreVerticalIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onOpen}>View details</DropdownMenuItem>
            <DropdownMenuItem render={<Link href={facilityHref} />}>View facility</DropdownMenuItem>
            {cancellable ? (
              <DropdownMenuItem disabled={Boolean(blocked) || !online} onClick={onCancel} className="md:hidden">
                Cancel booking
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </ItemActions>
    </Item>
  );
}
