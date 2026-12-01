"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import type { CalendarFeedItem } from "@/lib/api/domains/calendar/types";
import { formatInZone } from "@/lib/format/date";

const openLabel: Record<CalendarFeedItem["kind"], string> = {
  event: "Open event",
  rsvp: "Open event",
  meeting: "Open meeting",
  school: "Open school calendar",
  bus_shift: "Open shift",
  booking: "Open booking",
  household_task: "Open task",
};
const kindName: Record<CalendarFeedItem["kind"], string> = {
  event: "Event",
  rsvp: "Event you're going to",
  meeting: "Committee meeting",
  school: "School date",
  bus_shift: "Bus shift",
  booking: "Facility booking",
  household_task: "Household task",
};

/** Item details, opened by ?item= and closed by removing it. */
export function CalendarItemDialog({ item, timeZone }: { item: CalendarFeedItem; timeZone: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const close = () => {
    const next = new URLSearchParams(params);
    next.delete("item");
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  const when = item.allDay
    ? item.endDate && item.endDate !== item.date
      ? `${formatInZone(item.date ?? "", "date", timeZone)} to ${formatInZone(item.endDate, "date", timeZone)} (all day)`
      : `${formatInZone(item.date ?? "", "dateLong", timeZone)} (all day)`
    : null;
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && close()}
      title={item.title}
      description={item.holiday ? "School holiday" : kindName[item.kind]}
      footer={
        <ButtonLink href={item.href} className="h-11">
          {openLabel[item.kind]}
        </ButtonLink>
      }
    >
      <div className="space-y-3">
        {item.status ? <StatusBadge status={item.status} /> : null}
        <p>
          {when ?? (
            <>
              <DateText value={item.startAt ?? ""} format="datetime" timeZone={timeZone} /> to{" "}
              <DateText value={item.endAt ?? ""} format="datetime" timeZone={timeZone} />
            </>
          )}
        </p>
        <MetaList
          items={[
            ...(item.location ? [{ label: "Where", value: item.location }] : []),
            ...(item.committee ? [{ label: "Committee", value: item.committee.name }] : []),
            ...(item.kind === "rsvp" ? [{ label: "Your status", value: "Going" }] : []),
          ]}
        />
      </div>
    </ResponsiveDialog>
  );
}
