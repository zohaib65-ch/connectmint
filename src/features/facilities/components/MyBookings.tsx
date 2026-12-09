"use client";

import { useState } from "react";
import { CalendarCheckIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ItemGroup } from "@/components/ui/item";
import type { Booking } from "@/lib/api/domains/facilities/types";
import { FocusRefresh } from "../../common/client";
import { BookingDetailDialog, BookingRow, CancelBookingDialog } from "./BookingParts";

type Tab = "upcoming" | "past" | "cancelled";

const EMPTY: Record<Tab, { title: string; description: string }> = {
  upcoming: { title: "Bookings show here", description: "Your household hasn't booked a facility yet. Browse facilities." },
  past: { title: "Past bookings show here", description: "Past bookings show here once a booking's time has passed." },
  cancelled: { title: "Cancelled and declined bookings show here", description: "You don't have any." },
};

/** FAC-03: the household's bookings, with details and cancel. */
export function MyBookings({ campId, base, timeZone, viewerId, tab, items, loadedAt }: { campId: string; base: string; timeZone: string; viewerId: string; tab: Tab; items: Booking[]; loadedAt: number }) {
  const [detail, setDetail] = useState<string | null>(null);
  const [cancel, setCancel] = useState<Booking | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const tabs = (["upcoming", "past", "cancelled"] as Tab[]).map((id) => ({
    id,
    label: { upcoming: "Upcoming", past: "Past", cancelled: "Cancelled and declined" }[id],
    href: `${base}/facilities/bookings${id === "upcoming" ? "" : `?tab=${id}`}`,
  }));
  return (
    <div className="flex max-w-[960px] flex-col gap-4">
      <FocusRefresh />
      <OfflineBanner message={`You're offline. Showing bookings from ${new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" }).format(loadedAt)}.`} />
      <NavTabs label="Booking status" tabs={tabs} active={tab} />
      {alert ? (
        <Alert className="bg-attention-soft">
          <AlertDescription className="text-foreground">{alert}</AlertDescription>
        </Alert>
      ) : null}
      {items.length === 0 ? (
        <EmptyState icon={CalendarCheckIcon} {...EMPTY[tab]} action={tab === "upcoming" ? <ButtonLink href={`${base}/facilities`}>Browse facilities</ButtonLink> : undefined} />
      ) : (
        <ItemGroup className="gap-3">
          {items.map((b) => (
            <BookingRow
              key={b.id}
              b={b}
              timeZone={timeZone}
              viewerId={viewerId}
              facilityHref={`${base}/facilities/${b.facility.id}`}
              now={loadedAt}
              onOpen={() => setDetail(b.id)}
              onCancel={() => {
                setAlert(null);
                setCancel(b);
              }}
            />
          ))}
        </ItemGroup>
      )}
      {detail ? <BookingDetailDialog campId={campId} bookingId={detail} timeZone={timeZone} onClose={() => setDetail(null)} /> : null}
      {cancel ? <CancelBookingDialog campId={campId} booking={cancel} open onOpenChange={(o) => !o && setCancel(null)} onDone={() => setCancel(null)} onConflict={setAlert} /> : null}
    </div>
  );
}
