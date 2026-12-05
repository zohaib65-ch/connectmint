"use client";

import { AlertTriangleIcon, TicketIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { EventDetail, MyRegistration } from "@/lib/api/domains/events/types";
import type { Problem } from "@/lib/api/problem";
import { cancelRegistrationAction, registerAction, updateRegistrationAction } from "../actions";
import { partyText, peopleText } from "../labels";

type Child = { id: string; firstName: string; age?: number };
const OFFLINE = "Connect to change your registration.";

export function RegistrationPanel({
  campId,
  base,
  timeZone,
  event: e,
  mine,
  childNames,
}: {
  campId: string;
  base: string;
  timeZone: string;
  event: EventDetail;
  mine: MyRegistration | null;
  childNames: Child[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [dialog, setDialog] = useState<null | { waitlist: boolean }>(null);
  const [closedAlert, setClosedAlert] = useState(false);

  if (!e.registrationRequired)
    return (
      <SectionCard title="Your registration">
        <p className="text-sm">This event doesn&apos;t need registration. Just come along.</p>
      </SectionCard>
    );

  const reg = mine?.registration ?? null;
  const household = mine?.eligibleAttendees;
  const full = e.placesLeft !== undefined && e.placesLeft === 0;
  const closed = !e.registrationOpen;
  const openDialog = (waitlist: boolean) => {
    setClosedAlert(false);
    setDialog({ waitlist });
  };

  const primary = reg ? (
    reg.status === "confirmed" && e.status !== "cancelled" ? (
      <ButtonLink className="min-h-11 w-full" href={`${base}/tickets/${reg.id}`}>
        <TicketIcon aria-hidden />
        View ticket
      </ButtonLink>
    ) : null
  ) : !household ? null : (
    <OnlineOnly reason={OFFLINE}>
      <Button className="min-h-11 w-full" disabled={closed || e.status === "cancelled"} onClick={() => openDialog(full && e.waitlistEnabled)}>
        {full && e.waitlistEnabled ? "Join waitlist" : "Register"}
      </Button>
    </OnlineOnly>
  );

  return (
    <SectionCard title="Your registration">
      <div className="space-y-3 text-sm">
        {closedAlert ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden />
            <AlertDescription>Registration closed while you were registering.</AlertDescription>
          </Alert>
        ) : null}
        {reg ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                status={reg.status === "confirmed" ? "registered" : reg.status === "waitlisted" ? "waitlisted" : "cancelled"}
                label={reg.status === "confirmed" ? "Confirmed" : reg.status === "waitlisted" ? `Waitlisted, position ${reg.waitlistPosition ?? "?"}` : "Cancelled"}
              />
              <span>{partyText(reg.party)}</span>
            </div>
            {reg.consentAcceptedAt ? (
              <p className="text-muted-foreground">
                Consent accepted <DateText value={reg.consentAcceptedAt} format="date" timeZone={timeZone} />
              </p>
            ) : null}
            <div className="flex flex-col gap-2">
              <div className="hidden lg:block">{primary}</div>
              {e.registrationOpen ? (
                <OnlineOnly reason={OFFLINE}>
                  <Button variant="outline" onClick={() => openDialog(reg.status === "waitlisted")}>
                    Add family
                  </Button>
                </OnlineOnly>
              ) : null}
              {e.status === "published" ? (
                <CancelRegistration campId={campId} eventId={e.id} registrationId={reg.id} online={online} />
              ) : null}
            </div>
          </>
        ) : household ? (
          <>
            <p>
              Your household: {partyText({ adults: household.adults.length, children: household.childIds.length })}
            </p>
            {e.placesLeft !== undefined ? (
              <p className="text-muted-foreground tabular">{full ? (e.waitlistEnabled ? "The event is full. You can join the waitlist." : "The event is full.") : `${e.placesLeft} places left`}</p>
            ) : null}
            <div className="hidden lg:block">{primary}</div>
            {closed && e.status !== "cancelled" ? (
              <p className="text-[13px] text-muted-foreground">
                Registration closed on <DateText value={e.registrationClosesAt ?? e.startsAt} format="datetime" timeZone={timeZone} />.
              </p>
            ) : null}
            {e.status === "cancelled" ? <p className="text-[13px] text-muted-foreground">This event was cancelled.</p> : null}
          </>
        ) : (
          <p className="text-muted-foreground">Registration is for residents with a household in this camp.</p>
        )}
      </div>

      {primary ? <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background p-3 lg:hidden">{primary}</div> : null}

      {dialog && household ? (
        <AddFamilyDialog
          key={reg?.version ?? "new"}
          open
          onOpenChange={(o) => !o && setDialog(null)}
          campId={campId}
          event={e}
          adults={household.adults}
          childIds={household.childIds}
          childNames={childNames}
          registration={reg}
          initialWaitlist={dialog.waitlist}
          onClosed={() => {
            setDialog(null);
            setClosedAlert(true);
            router.refresh();
          }}
          onDone={() => {
            setDialog(null);
            router.refresh();
          }}
        />
      ) : null}
    </SectionCard>
  );
}

function CancelRegistration({ campId, eventId, registrationId, online }: { campId: string; eventId: string; registrationId: string; online: boolean }) {
  const router = useRouter();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="ghost" className="text-destructive" disabled={!online}>
          Cancel registration
        </Button>
      }
      title="Cancel your registration?"
      description="Your places go to the next household on the waitlist."
      confirmLabel="Cancel registration"
      tone="destructive"
      onConfirm={async () => {
        const res = await cancelRegistrationAction(campId, eventId, registrationId);
        if (!res.ok) {
          toast.add({ title: res.problem.code === "event_started" ? "The event has started, so you can't cancel now." : "We couldn't cancel your registration. Nothing was changed. Try again.", type: "error" });
          router.refresh();
          return;
        }
        toast.add({ title: "Registration cancelled", type: "success" });
        router.refresh();
      }}
    />
  );
}

function AddFamilyDialog({
  open,
  onOpenChange,
  campId,
  event: e,
  adults,
  childIds,
  childNames,
  registration,
  initialWaitlist,
  onClosed,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  event: EventDetail;
  adults: { personId: string; name: string }[];
  childIds: string[];
  childNames: Child[];
  registration: MyRegistration["registration"];
  initialWaitlist: boolean;
  onClosed: () => void;
  onDone: () => void;
}) {
  const [selected, setSelected] = useState<string[]>(() => registration?.attendees.map((a) => a.personId) ?? adults.slice(0, 1).map((a) => a.personId));
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consentError, setConsentError] = useState<string | null>(null);
  const [capacity, setCapacity] = useState<{ left: number; waitlist: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [key] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random())));
  const [pending, startTransition] = useTransition();
  const needsConsent = e.consentRequired && !registration;
  const editing = Boolean(registration);
  const left = e.placesLeft ?? Infinity;
  const ownPlaces = registration?.status === "confirmed" ? registration.attendees.length : 0;

  const toggle = (id: string, on: boolean) => setSelected((s) => (on ? [...s, id] : s.filter((x) => x !== id)));
  const children = childIds.map((id) => ({ id, label: childNames.find((c) => c.id === id)?.firstName ?? "Child (name not shown)" }));

  const handle = (p: Problem) => {
    if (p.code === "capacity_reached") {
      const cur = (p.current ?? {}) as { placesLeft?: number };
      setCapacity({ left: cur.placesLeft ?? 0, waitlist: e.waitlistEnabled });
      return;
    }
    if (p.code === "registration_closed") return onClosed();
    if (p.status === 412) {
      setError("Your household changed this registration a moment ago. Check it and try again.");
      return;
    }
    if (p.code === "consent_required" || p.code === "consent_outdated") {
      setConsentError(p.detail ?? "Accept the consent statement to register.");
      return;
    }
    if (p.status === 422 || p.status === 403) {
      setError(p.errors?.[0]?.message ?? p.detail ?? "Check who you're registering.");
      return;
    }
    setFailed(true);
    toast.add({ title: "We couldn't register you. Nothing was changed. Try again.", type: "error" });
  };

  const submit = (joinWaitlist: boolean) => {
    setError(null);
    setConsentError(null);
    setFailed(false);
    if (!selected.length) {
      setError("Choose at least one person.");
      return;
    }
    if (!joinWaitlist && registration?.status !== "waitlisted" && selected.length > left + ownPlaces) {
      setError(`Only ${left + ownPlaces} places are left. Remove people or join the waitlist.`);
      return;
    }
    if (needsConsent && !consent) {
      setConsentError("Accept the consent statement to register.");
      return;
    }
    startTransition(async () => {
      if (editing && registration) {
        const res = await updateRegistrationAction(campId, e.id, registration.id, selected, registration.version);
        if (!res.ok) return handle(res.problem);
        toast.add({ title: "Registration updated", type: "success" });
        return onDone();
      }
      const res = await registerAction(
        campId,
        e.id,
        { attendeePersonIds: selected, joinWaitlist, ...(needsConsent ? { consent: { accepted: true as const, consentVersion: e.consentVersion ?? 1 } } : {}) },
        `${key}:${joinWaitlist ? "w" : "r"}`,
      );
      if (!res.ok) return handle(res.problem);
      toast.add({ title: res.data.status === "confirmed" ? "You're registered" : "You're on the waitlist", type: "success" });
      onDone();
    });
  };

  const label = editing ? "Save changes" : initialWaitlist ? `Join waitlist with ${peopleText(selected.length)}` : `Register ${peopleText(selected.length)}`;

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => !pending && onOpenChange(o)}
      title={editing ? "Add family" : initialWaitlist ? "Join the waitlist" : "Register for this event"}
      description={e.title}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={() => submit(initialWaitlist)} disabled={pending} aria-busy={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            {label}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {capacity ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden />
            <AlertDescription className="space-y-2">
              <p>Only {capacity.left} places are left now. Remove people or join the waitlist.</p>
              {capacity.waitlist ? (
                <Button size="sm" variant="outline" onClick={() => submit(true)} disabled={pending}>
                  Join waitlist
                </Button>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}
        {failed ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden />
            <AlertDescription>We couldn&apos;t register you. Nothing was changed. Try again.</AlertDescription>
          </Alert>
        ) : null}
        <FieldSet data-invalid={Boolean(error)}>
          <FieldLegend variant="label">Who is coming?</FieldLegend>
          {adults.map((a) => (
            <PersonRow key={a.personId} id={a.personId} label={a.name} hint="Adult" checked={selected.includes(a.personId)} onChange={toggle} />
          ))}
          {children.map((c) => (
            <PersonRow key={c.id} id={c.id} label={c.label} hint="Child" checked={selected.includes(c.id)} onChange={toggle} />
          ))}
          {error ? <FieldError>{error}</FieldError> : null}
        </FieldSet>
        {needsConsent ? (
          <div className="space-y-2 rounded-card border p-3">
            <p className="text-sm font-medium">Consent</p>
            <p className="text-sm whitespace-pre-line">{e.consentText}</p>
            <Field orientation="horizontal" data-invalid={Boolean(consentError)}>
              <Checkbox id="evt-consent" checked={consent} onCheckedChange={(v) => setConsent(Boolean(v))} aria-labelledby="evt-consent-label" aria-invalid={Boolean(consentError)} />
              <FieldContent>
                <FieldLabel id="evt-consent-label" htmlFor="evt-consent">
                  I agree on behalf of the people I&apos;m registering
                </FieldLabel>
                {consentError ? <FieldError>{consentError}</FieldError> : null}
              </FieldContent>
            </Field>
          </div>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}

function PersonRow({ id, label, hint, checked, onChange }: { id: string; label: string; hint: string; checked: boolean; onChange: (id: string, on: boolean) => void }) {
  const cid = `att-${id}`;
  return (
    <Field orientation="horizontal">
      <Checkbox id={cid} checked={checked} onCheckedChange={(v) => onChange(id, Boolean(v))} aria-labelledby={`${cid}-label`} />
      <FieldContent>
        <FieldLabel id={`${cid}-label`} htmlFor={cid}>
          {label}
        </FieldLabel>
        <span className="text-[13px] text-muted-foreground">{hint}</span>
      </FieldContent>
    </Field>
  );
}
