"use client";
import { BrandLogo } from "@/components/layout/BrandLogo";

import { CheckCircle2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { signOutQuietAction } from "@/features/auth/actions";
import type { MaintenanceLink } from "@/lib/api/domains/maintenance/types";
import { ensureContrast } from "@/lib/format/color";
import { formatInZone } from "@/lib/format/date";
import { acknowledgeLinkAction, confirmLinkAction } from "../actions";
import { statusBadge, urgencyBadge } from "../labels";

type Camp = { name: string; initials: string; brandColor: string } | null;

/** DeepLinkCard: the centred public card for MNT-08 with the camp lockup. */
export function DeepLinkFrame({ camp, children }: { camp: Camp; children: ReactNode }) {
  return (
    <main className="min-h-svh bg-background px-4">
      <div className="mx-auto mt-[15vh] w-full max-w-[480px] rounded-card border bg-card p-6 shadow-sm">
        {camp ? (
          <div className="mb-4 flex items-center gap-3">
            <span
              aria-hidden
              className="flex size-12 items-center justify-center rounded-full font-semibold text-primary-foreground"
              style={{ background: ensureContrast(camp.brandColor).color }}
            >
              {camp.initials}
            </span>
            <span className="font-heading text-lg">{camp.name}</span>
          </div>
        ) : (
          <BrandLogo className="mb-4" />
        )}
        <div className="flex flex-col gap-4">{children}</div>
      </div>
    </main>
  );
}

export function SwitchAccountButton({ token }: { token: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <SubmitButton
      type="button"
      pending={pending}
      className="h-11 w-full"
      onClick={async () => {
        setPending(true);
        await signOutQuietAction();
        router.replace(`/login?next=${encodeURIComponent(`/m/${token}`)}`);
      }}
    >
      Switch account
    </SubmitButton>
  );
}

/** External routing recipient: read-only summary and Acknowledge. */
export function ExternalRequest({ token, link }: { token: string; link: MaintenanceLink }) {
  const r = link.request!;
  const [ack, setAck] = useState<string | null>(r.acknowledgedAt ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tz = "UTC";
  return (
    <>
      <h1 className="text-xl">
        {r.reference}: {r.category}
      </h1>
      <MetaList
        items={[
          {
            label: "Location",
            value:
              r.location.type === "house" ? <HouseChip number={r.location.houseNumber ?? ""} /> : (r.location.areaName ?? "Common area"),
          },
          { label: "Urgency", value: <StatusBadge {...urgencyBadge[r.urgency]} size="sm" /> },
          { label: "Status", value: <StatusBadge {...statusBadge[r.status]} size="sm" /> },
          { label: "Submitted", value: <time dateTime={r.createdAt}>{formatInZone(r.createdAt, "datetime", tz)} UTC</time> },
        ]}
      />
      <p className="whitespace-pre-wrap">{r.description}</p>
      {ack ? (
        <Alert>
          <CheckCircle2Icon aria-hidden />
          <AlertDescription className="text-foreground">Acknowledged by you at {formatInZone(ack, "time", tz)} UTC.</AlertDescription>
        </Alert>
      ) : (
        <SubmitButton
          type="button"
          pending={pending}
          className="h-11 w-full"
          onClick={async () => {
            setPending(true);
            setError(null);
            const res = await acknowledgeLinkAction(token);
            setPending(false);
            if (res.ok) {
              setAck(res.data.acknowledgedAt);
              toast.add({ title: "Request acknowledged", type: "success" });
            } else if (res.problem.code === "already_acknowledged") {
              const cur = res.problem.current as { acknowledgedAt?: string; by?: string } | undefined;
              setError(
                `Already acknowledged${cur?.by ? ` by ${cur.by}` : ""}${cur?.acknowledgedAt ? ` at ${formatInZone(cur.acknowledgedAt, "time", tz)} UTC` : ""}.`,
              );
            } else setError(res.problem.detail ?? "We couldn't open this link. Try again in a moment.");
          }}
        >
          Acknowledge request
        </SubmitButton>
      )}
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <p className="text-sm text-muted-foreground">To add a message, reply to the email. Your reply is posted to the request thread.</p>
    </>
  );
}

/** Recipient verification: requires a click (POST) so link scanners can't verify. */
export function ConfirmAddress({ token, link }: { token: string; link: MaintenanceLink }) {
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (done)
    return (
      <>
        <h1 className="text-xl">Address confirmed</h1>
        <p>You&apos;ll get maintenance emails for {link.camp.name}.</p>
      </>
    );
  return (
    <>
      <h1 className="text-xl">
        Confirm {link.email} for maintenance emails from {link.camp.name}
      </h1>
      <SubmitButton
        type="button"
        pending={pending}
        className="h-11 w-full"
        onClick={async () => {
          setPending(true);
          const res = await confirmLinkAction(token);
          setPending(false);
          if (res.ok) {
            setDone(true);
            toast.add({ title: "Address confirmed", type: "success" });
          } else
            setError(
              res.problem.status === 409
                ? "This address is already confirmed. You don't need to do anything else."
                : (res.problem.detail ?? "We couldn't open this link. Try again in a moment."),
            );
        }}
      >
        Confirm this address
      </SubmitButton>
      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
    </>
  );
}

export function RetryButton() {
  const router = useRouter();
  return (
    <Button className="h-11 w-full" onClick={() => router.refresh()}>
      Try again
    </Button>
  );
}
