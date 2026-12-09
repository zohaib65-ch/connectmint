"use client";

import { AlertTriangleIcon, CheckCircle2Icon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { QrScanner } from "@/components/shared/media/QrScanner";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldContent, FieldError, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/use-online";
import type { Participant, RegistrationRow } from "@/lib/api/domains/events/types";
import { formatInZone } from "@/lib/format/date";
import { checkInAction, participantsAction, searchRegistrationsAction, undoCheckInAction } from "../actions";
import { peopleText } from "../labels";
import { MetaLine } from "@/components/shared/display/MetaLine";

const consentLine = (p: Participant, tz: string) =>
  p.consent === "given" && p.consentAt ? (
    <>
      Consent given on <DateText value={p.consentAt} format="date" timeZone={tz} />
    </>
  ) : p.consent === "missing" ? (
    <span className="text-destructive">Consent missing</span>
  ) : null;

export function CheckInView({ campId, eventId, timeZone, initial }: { campId: string; eventId: string; timeZone: string; initial: RegistrationRow[] }) {
  const router = useRouter();
  const mobile = useIsMobile();
  const online = useOnline();
  const [tab, setTab] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [scanMsg, setScanMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [version, setVersion] = useState(0);
  const activeTab = tab ?? (mobile ? "scan" : "search");

  const onScan = async (raw: string) => {
    const token = raw.trim();
    if (!online) {
      setScanMsg({ tone: "error", text: "You're offline. Check-in needs a connection so nobody is checked in twice." });
      return;
    }
    if (token.length < 6 || token.length > 64) {
      setScanMsg({ tone: "error", text: "Enter the code printed under the QR." });
      return;
    }
    const res = await checkInAction(campId, eventId, { ticketToken: token });
    if (!res.ok) {
      const p = res.problem;
      const cur = (p.current ?? {}) as { at?: string };
      const text =
        p.code === "already_checked_in"
          ? `Everyone on this ticket is already checked in. The last check-in was at ${cur.at ? formatInZone(cur.at, "time", timeZone) : "an earlier time"}.`
          : p.code === "ticket_invalid" || p.code === "ticket_wrong_event" || p.code === "registration_cancelled" || p.code === "registration_waitlisted"
            ? (p.detail ?? p.title)
            : "Check-in wasn't saved. Try again.";
      setScanMsg({ tone: "error", text });
      return;
    }
    const n = res.data.checkedIn.length;
    toast.add({ title: `${peopleText(n)} checked in`, type: "success" });
    setScanMsg({ tone: "ok", text: `${peopleText(n)} checked in for House ${res.data.registration.houseNumber}.` });
    setOpenId(res.data.registration.id);
    setVersion((v) => v + 1);
    router.refresh();
  };

  const panel = openId ? (
    <CheckInSheetBody
      key={`${openId}-${version}`}
      campId={campId}
      eventId={eventId}
      registrationId={openId}
      timeZone={timeZone}
      onChanged={() => router.refresh()}
    />
  ) : (
    <p className="text-sm text-muted-foreground">Scan a ticket or pick a household to see who is checking in.</p>
  );

  return (
    <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
      <div className="min-w-0 flex-1 space-y-4">
        <Tabs value={activeTab} onValueChange={(v) => setTab(String(v))}>
          <TabsList>
            <TabsTrigger value="scan">Scan</TabsTrigger>
            <TabsTrigger value="search">Search</TabsTrigger>
          </TabsList>
          <TabsContent value="scan" className="space-y-3 pt-3">
            <div aria-live="polite">
              {scanMsg ? (
                <Alert variant={scanMsg.tone === "error" ? "destructive" : "default"}>
                  {scanMsg.tone === "error" ? <AlertTriangleIcon aria-hidden /> : <CheckCircle2Icon aria-hidden />}
                  <AlertDescription>{scanMsg.text}</AlertDescription>
                </Alert>
              ) : null}
            </div>
            {online ? (
              <QrScanner onResult={onScan} manualLabel="Ticket code" />
            ) : (
              <p className="text-sm text-muted-foreground">You&apos;re offline. Check-in needs a connection so nobody is checked in twice.</p>
            )}
            <p className="text-[13px] text-muted-foreground">If the camera is blocked, allow camera access in your browser settings, or search by name.</p>
          </TabsContent>
          <TabsContent value="search" className="pt-3">
            <CheckInSearch campId={campId} eventId={eventId} initial={initial} onOpen={setOpenId} />
          </TabsContent>
        </Tabs>
      </div>
      {mobile ? (
        <ResponsiveDialog open={Boolean(openId)} onOpenChange={(o) => !o && setOpenId(null)} title="Check in">
          {panel}
        </ResponsiveDialog>
      ) : (
        <aside className="w-full rounded-card border bg-card p-4 lg:w-96 lg:shrink-0 shadow-card" aria-label="Attendees">
          {panel}
        </aside>
      )}
    </div>
  );
}

function CheckInSearch({ campId, eventId, initial, onOpen }: { campId: string; eventId: string; initial: RegistrationRow[]; onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [searched, setSearched] = useState("");
  const error = q.trim().length === 1 ? "Type at least 2 characters." : null;

  useEffect(() => {
    const term = q.trim();
    if (term.length === 1) return;
    const t = setTimeout(
      () =>
        startTransition(async () => {
          const res = await searchRegistrationsAction(campId, eventId, { q: term || undefined, status: "confirmed", limit: 30 });
          if (!res.ok) {
            setFailed(true);
            return;
          }
          setFailed(false);
          setRows(res.data.items);
          setSearched(term);
        }),
      term ? 300 : 0,
    );
    return () => clearTimeout(t);
  }, [q, campId, eventId]);

  return (
    <div className="space-y-3">
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor="checkin-search">Search by name or house number</FieldLabel>
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput placeholder="Name or house number" id="checkin-search" type="search" value={q} aria-invalid={Boolean(error)} onChange={(e) => setQ(e.target.value)} className="min-h-11" />
        </InputGroup>
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      {failed ? <p className="text-sm text-destructive">We couldn&apos;t search right now. Try again.</p> : null}
      {pending && !rows.length ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No one matches &apos;{searched}&apos;. Check the spelling or search by house number.</p>
      ) : (
        <ul className="divide-y rounded-card border bg-card shadow-card" aria-busy={pending}>
          {rows.map((r) => (
            <li key={r.id}>
              <Button type="button" variant="ghost" onClick={() => onOpen(r.id)} className="h-auto min-h-14 w-full justify-start gap-3 rounded-none p-3 text-left font-normal">
                <HouseChip number={r.houseNumber} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.registrant.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {peopleText(r.checkedIn.total)}, {r.checkedIn.count} checked in
                  </span>
                </span>
                <StatusBadge size="sm" status={r.checkedIn.count === r.checkedIn.total ? "completed" : r.checkedIn.count ? "in_progress" : "expected"} label={r.checkedIn.count === r.checkedIn.total ? "Checked in" : r.checkedIn.count ? "Partly in" : "Expected"} />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One registration's attendees with per-attendee check-in and undo. Never cached offline. */
export function CheckInSheetBody({
  campId,
  eventId,
  registrationId,
  timeZone,
  onChanged,
  readOnly = false,
}: {
  campId: string;
  eventId: string;
  registrationId: string;
  timeZone: string;
  onChanged: () => void;
  readOnly?: boolean;
}) {
  const online = useOnline();
  const [items, setItems] = useState<Participant[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = useCallback(async () => {
    const res = await participantsAction(campId, eventId, registrationId);
    if (!res.ok) return setFailed(true);
    setFailed(false);
    setItems(res.data.items);
  }, [campId, eventId, registrationId]);

  useEffect(() => {
    let alive = true;
    void participantsAction(campId, eventId, registrationId).then((res) => {
      if (!alive) return;
      if (!res.ok) setFailed(true);
      else setItems(res.data.items);
    });
    const t = setInterval(() => document.visibilityState === "visible" && void load(), 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [campId, eventId, registrationId, load]);

  if (failed) return <p className="text-sm text-destructive">We couldn&apos;t load this household&apos;s attendees. Try again.</p>;
  if (!items)
    return (
      <div className="space-y-2" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );

  const name = (p: Participant) => (p.nameHidden ? "Child (name hidden by guardian)" : (p.name ?? "Attendee"));
  const checkIn = () => {
    setError(null);
    setNotice(null);
    if (!selected.length) return setError("Choose who is checking in.");
    startTransition(async () => {
      const res = await checkInAction(campId, eventId, { registrationId, attendeeIds: selected });
      if (!res.ok) {
        const cur = (res.problem.current ?? {}) as { name?: string; by?: string; at?: string };
        if (res.problem.code === "already_checked_in")
          setNotice(`${cur.name ?? "Someone"} was checked in by ${cur.by ?? "another staff member"} at ${cur.at ? formatInZone(cur.at, "time", timeZone) : "an earlier time"}.`);
        else toast.add({ title: "Check-in wasn't saved. Try again.", type: "error" });
        await load();
        return;
      }
      toast.add({ title: `${peopleText(res.data.checkedIn.length)} checked in`, type: "success" });
      setSelected([]);
      await load();
      onChanged();
    });
  };

  return (
    <div className="space-y-3">
      <div aria-live="polite">{notice ? <p className="text-sm text-destructive">{notice}</p> : null}</div>
      <ul className="divide-y">
        {items.map((p) => {
          const id = `ci-${p.attendeeId}`;
          return (
            <li key={p.attendeeId} className="flex items-center gap-3 py-2">
              {p.checkIn ? (
                <CheckCircle2Icon aria-hidden className="size-5 shrink-0 text-primary" />
              ) : (
                <Checkbox
                  id={id}
                  disabled={readOnly || !online}
                  checked={selected.includes(p.attendeeId)}
                  onCheckedChange={(v) => setSelected((s) => (v ? [...s, p.attendeeId] : s.filter((x) => x !== p.attendeeId)))}
                  aria-labelledby={`${id}-l`}
                  className="size-5"
                />
              )}
              <Field className="min-w-0 flex-1">
                <FieldContent>
                  <FieldLabel id={`${id}-l`} htmlFor={id}>
                    {name(p)}
                  </FieldLabel>
                  <span className="text-[13px] text-muted-foreground">
                    <MetaLine>
                      {p.kind === "child" ? `Child${p.age !== undefined ? `, ${p.age}` : ""}` : "Adult"}
                      {consentLine(p, timeZone) || null}
                    </MetaLine>
                  </span>
                  {p.checkIn ? (
                    <span className="text-[13px]">
                      Checked in <DateText value={p.checkIn.at} format="time" timeZone={timeZone} /> by {p.checkIn.by.name}
                    </span>
                  ) : null}
                </FieldContent>
              </Field>
              {p.checkIn && !readOnly ? (
                <ConfirmDialog
                  trigger={
                    <Button variant="ghost" size="sm" disabled={!online}>
                      Undo
                    </Button>
                  }
                  title={`Undo check-in for ${name(p)}?`}
                  description="They show as not checked in until someone checks them in again."
                  confirmLabel="Undo check-in"
                  onConfirm={async () => {
                    const res = await undoCheckInAction(campId, eventId, p.checkIn!.id);
                    if (!res.ok) toast.add({ title: res.problem.detail ?? "Check-in wasn't changed. Try again.", type: "error" });
                    else toast.add({ title: "Check-in undone", type: "success" });
                    await load();
                    onChanged();
                  }}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      {!readOnly && items.some((p) => !p.checkIn) ? (
        <Field data-invalid={Boolean(error)}>
          <Button className="min-h-11 w-full" onClick={checkIn} disabled={pending || !online} aria-busy={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            Check in
          </Button>
          {error ? <FieldError>{error}</FieldError> : null}
          {!online ? <span className="text-[13px] text-muted-foreground">You&apos;re offline. Check-in needs a connection.</span> : null}
        </Field>
      ) : null}
    </div>
  );
}
