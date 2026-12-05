"use client";

import { DownloadIcon } from "lucide-react";
import Image from "next/image";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Ticket } from "@/lib/api/domains/events/types";
import { partyText } from "../labels";

/** QR card (backend-rendered qrImageUrl, D-025) plus event and party details. No attendee names. */
export function TicketView({ ticket: t, timeZone }: { ticket: Ticket; timeZone: string }) {
  const online = useOnline();
  const cancelled = t.status === "cancelled" || t.event.status === "cancelled";
  const download = () => {
    if (!t.qrImageUrl) return;
    const a = document.createElement("a");
    a.href = t.qrImageUrl;
    a.download = `ticket-${t.registrationId}.svg`;
    a.click();
    toast.add({ title: "Ticket downloaded", type: "success" });
  };
  return (
    <div className="flex max-w-[720px] flex-col gap-6 md:flex-row md:items-start">
      {!cancelled && t.qrImageUrl ? (
        <section aria-labelledby="ticket-qr" className="flex w-full flex-col items-center gap-3 rounded-card border bg-card p-4 text-center md:w-80 md:shrink-0 shadow-card">
          <div>
            <h2 id="ticket-qr" className="text-base">
              {t.event.title}
            </h2>
            <p className="text-sm text-muted-foreground">Show this code at the entrance</p>
          </div>
          <Image
            src={t.qrImageUrl}
            alt={`QR code ticket for ${t.event.title}`}
            width={280}
            height={280}
            unoptimized
            // eslint-disable-next-line no-restricted-syntax -- QR codes need a pure white quiet zone to scan
        className="aspect-square w-full max-w-[280px] rounded-control border bg-white p-2"
          />
          {t.ticketToken ? <p className="font-mono text-sm break-all select-all">{t.ticketToken}</p> : null}
          <Button variant="outline" className="min-h-11" onClick={download}>
            <DownloadIcon aria-hidden />
            Download ticket
          </Button>
        </section>
      ) : null}
      <div className="flex-1 space-y-4">
        {cancelled ? (
          <Alert variant="destructive">
            <AlertDescription>{t.event.status === "cancelled" ? "This event was cancelled. This ticket no longer works." : "This registration was cancelled. This ticket no longer works."}</AlertDescription>
          </Alert>
        ) : null}
        {t.checkedInAt && !cancelled ? (
          <Alert>
            <AlertDescription>
              You checked in at <DateText value={t.checkedInAt} format="time" timeZone={timeZone} />.
            </AlertDescription>
          </Alert>
        ) : null}
        <MetaList
          items={[
            { label: "When", value: <><DateText value={t.event.startsAt} format="date" timeZone={timeZone} />, <DateText value={t.event.startsAt} end={t.event.endsAt} format="timeRange" timeZone={timeZone} /></> },
            { label: "Where", value: t.event.venueName },
            { label: "Household", value: <HouseChip number={t.houseNumber} /> },
            { label: "Party", value: partyText(t.party) },
            {
              label: "Status",
              value: cancelled ? (
                <StatusBadge status="cancelled" />
              ) : t.checkedInAt ? (
                <StatusBadge status="completed" label="Checked in" />
              ) : (
                <StatusBadge status="registered" label="Confirmed" />
              ),
            },
          ]}
        />
        {!cancelled ? <p className="text-sm text-muted-foreground">Turn up your screen brightness if the scanner can&apos;t read the code.</p> : null}
        {!online ? (
          <p className="text-sm text-muted-foreground">
            Updated <DateText value={t.updatedAt} format="relative" timeZone={timeZone} />
          </p>
        ) : null}
      </div>
    </div>
  );
}
