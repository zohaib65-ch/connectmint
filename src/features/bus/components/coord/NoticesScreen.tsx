"use client";

// BUS-16 Targeted notices: build an audience (buses, routes, stops, schools, grades, days, runs, volunteers), see the
// recipient count update live, then send by in-app, push and email. Also the sent history and the live-status
// templates volunteers pick from on BUS-07.

import { MegaphoneIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DatePicker } from "@/components/forms/fields-advanced";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { BusNotice, Direction, LiveStatusType, NoticeAudience, NoticeOptions, StatusTemplate, Weekday } from "@/lib/api/domains/bus/types";
import { WEEKDAYS } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { audiencePreviewAction, deleteStatusTemplateAction, saveStatusTemplateAction, sendNoticeAction } from "../../actions";
import { liveTypeLabel, problemText, weekdayShort } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";

type Ctx = { campId: string; timeZone: string };
type Data = { options: NoticeOptions; notices: { items: BusNotice[]; total: number }; templates: StatusTemplate[] };

const EMPTY: NoticeAudience = { allBuses: true, busIds: [], routeIds: [], stopIds: [], schools: [], grades: [], weekdays: [], directions: [], includeVolunteers: true, volunteersOnly: false };

function Multi<T extends string>({ legend, items, value, onChange }: { legend: string; items: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void }) {
  if (!items.length) return null;
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-x-4">
        {items.map((i) => (
          <Label key={i.value} className="flex min-h-11 items-center gap-2 font-normal">
            <Checkbox checked={value.includes(i.value)} onCheckedChange={(on) => onChange(on ? [...value, i.value] : value.filter((x) => x !== i.value))} /> {i.label}
          </Label>
        ))}
      </div>
    </fieldset>
  );
}

export function NoticesScreen({ ctx, data, page }: { ctx: Ctx; data: Data; page: number }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const [aud, setAud] = useState<NoticeAudience>(EMPTY);
  const [count, setCount] = useState<{ households: number; volunteers: number } | null>(null);
  const [countError, setCountError] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [push, setPush] = useState(true);
  const [email, setEmail] = useState(false);
  const [toChannels, setToChannels] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  // Live recipient count, debounced; only the latest answer is kept.
  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const r = await audiencePreviewAction({ campId: ctx.campId, audience: aud });
        if (n !== seq.current) return;
        if (r.ok) {
          setCount(r.data);
          setCountError(false);
        } else setCountError(true);
      } catch {
        if (n === seq.current) setCountError(true);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [aud, ctx.campId]);

  const patch = (p: Partial<NoticeAudience>) => setAud({ ...aud, ...p });
  const total = count ? count.households + count.volunteers : 0;

  const send = async () => {
    setError(null);
    if (!title.trim()) return setError("Add a title.");
    if (!body.trim()) return setError("Write the notice.");
    if (count && total === 0) return setError("Nobody matches this audience. Widen it before sending.");
    const r = await exec("send", () => sendNoticeAction({ campId: ctx.campId, key: newKey(), notice: { audience: aud, title: title.trim(), body: body.trim(), urgency: urgent ? "urgent" : "normal", push, email, postToChannels: toChannels } }), {
      success: (n) => `Sent to ${n.delivered.households} households and ${n.delivered.volunteers} volunteers`,
      onProblem: (p) => (setError(problemText(p)), true),
    });
    if (r.ok) {
      setTitle("");
      setBody("");
      setUrgent(false);
    }
  };

  const cols: DataColumn<BusNotice>[] = [
    { id: "title", header: "Notice", cell: (n) => <span className="font-medium">{n.title}</span> },
    { id: "aud", header: "Audience", cell: (n) => n.audienceSummary },
    { id: "sent", header: "Sent", cell: (n) => `${formatInZone(n.sentAt, "datetime", ctx.timeZone)} · ${n.sender}`, hideOnMobile: true },
    { id: "reach", header: "Reached", align: "end", cell: (n) => <span className="tabular-nums">{n.delivered.households + n.delivered.volunteers}</span> },
    { id: "urg", header: "Urgency", cell: (n) => <StatusBadge status={n.urgency === "urgent" ? "overdue" : "draft"} label={n.urgency === "urgent" ? "Urgent" : "Normal"} size="sm" /> },
  ];

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Sending needs a connection." /> : null}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <SectionCard title="Who gets it">
          <div className="grid gap-4">
            <Label className="flex min-h-11 items-center gap-3">
              <Switch checked={aud.allBuses} onCheckedChange={(v) => patch({ allBuses: Boolean(v), busIds: [], routeIds: [], stopIds: [] })} /> Every bus
            </Label>
            {!aud.allBuses ? (
              <>
                <Multi legend="Buses" items={data.options.buses.map((b) => ({ value: b.id, label: b.name }))} value={aud.busIds} onChange={(busIds) => patch({ busIds })} />
                <Multi legend="Routes" items={data.options.routes.map((r) => ({ value: r.id, label: r.name }))} value={aud.routeIds} onChange={(routeIds) => patch({ routeIds })} />
                <Multi legend="Stops" items={data.options.stops.map((s) => ({ value: s.id, label: s.name }))} value={aud.stopIds} onChange={(stopIds) => patch({ stopIds })} />
              </>
            ) : null}
            <Multi legend="Schools" items={data.options.schools.map((s) => ({ value: s, label: s }))} value={aud.schools} onChange={(schools) => patch({ schools })} />
            <Multi legend="Grades" items={data.options.grades.map((g) => ({ value: g, label: g }))} value={aud.grades} onChange={(grades) => patch({ grades })} />
            <Multi<Weekday> legend="Riding on (any day if none)" items={WEEKDAYS.map((d) => ({ value: d, label: weekdayShort[d] }))} value={aud.weekdays} onChange={(weekdays) => patch({ weekdays })} />
            <Multi<Direction> legend="Run (both if none)" items={[{ value: "am", label: "Morning" }, { value: "pm", label: "Afternoon" }]} value={aud.directions} onChange={(directions) => patch({ directions })} />
            <div className="grid w-full gap-1.5 sm:w-56">
              <Label htmlFor="n-date">Only riders on (optional)</Label>
              <DatePicker id="n-date" value={aud.date} clearable onChange={(v) => patch({ date: v || undefined })} />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Label className="flex min-h-11 items-center gap-3">
                <Switch checked={aud.includeVolunteers} disabled={aud.volunteersOnly} onCheckedChange={(v) => patch({ includeVolunteers: Boolean(v) })} /> Include duty volunteers
              </Label>
              <Label className="flex min-h-11 items-center gap-3">
                <Switch checked={aud.volunteersOnly} onCheckedChange={(v) => patch({ volunteersOnly: Boolean(v), includeVolunteers: v ? true : aud.includeVolunteers })} /> Volunteers only
              </Label>
            </div>
            <Button variant="ghost" className="min-h-11 justify-self-start" onClick={() => setAud(EMPTY)}>
              Reset audience
            </Button>
          </div>
        </SectionCard>

        <div className="grid content-start gap-6">
          <div aria-live="polite" className="rounded-card border bg-muted/40 p-4">
            <p className="text-sm text-muted-foreground">Recipients</p>
            {countError ? (
              <p className="text-sm">We couldn’t count recipients. You can still send.</p>
            ) : count ? (
              <>
                <p className="text-3xl font-semibold tabular-nums">{total}</p>
                <p className="text-sm">
                  {count.households} households · {count.volunteers} volunteers
                </p>
              </>
            ) : (
              <Skeleton className="mt-1 h-9 w-24" />
            )}
          </div>

          <SectionCard title="Message">
            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor="n-title">Title</Label>
                <Input placeholder="Short title families will see" id="n-title" className="min-h-11" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="n-body">Notice</Label>
                <Textarea placeholder="Write the notice" id="n-body" rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} />
              </div>
              <Label className="flex min-h-11 items-center gap-3">
                <Switch checked={urgent} onCheckedChange={(v) => setUrgent(Boolean(v))} /> Urgent (bypasses quiet hours)
              </Label>
              <Label className="flex min-h-11 items-center gap-3">
                <Switch checked={push} onCheckedChange={(v) => setPush(Boolean(v))} /> Push notification
              </Label>
              <Label className="flex min-h-11 items-center gap-3">
                <Switch checked={email} onCheckedChange={(v) => setEmail(Boolean(v))} /> Email as well
              </Label>
              <Label className="flex min-h-11 items-center gap-3">
                <Switch checked={toChannels} onCheckedChange={(v) => setToChannels(Boolean(v))} /> Post in the bus channels
              </Label>
              {error ? (
                <Alert variant="destructive" role="alert">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}
              <ConfirmDialog
                trigger={<Button className="min-h-11" disabled={busy === "send" || !online}>Send notice</Button>}
                title={`Send to ${count ? total : "these"} recipients?`}
                description={count ? `${count.households} households and ${count.volunteers} volunteers get it in the app${push ? ", by push" : ""}${email ? " and by email" : ""}.` : "The audience you chose gets it."}
                confirmLabel="Send"
                onConfirm={async () => {
                  await send();
                  return true;
                }}
              />
            </div>
          </SectionCard>
        </div>
      </div>

      <SectionCard title="Sent notices">
        <DataTable columns={cols} rows={data.notices.items} getRowId={(n) => n.id} page={page} pageSize={10} total={data.notices.total} bare caption="Sent bus notices" empty={<EmptyState icon={MegaphoneIcon} title="No notices yet" description="Notices you send appear here with how many people they reached." />} />
      </SectionCard>

      <StatusTemplates ctx={ctx} items={data.templates} />
    </div>
  );
}

const TEMPLATE_TYPES: LiveStatusType[] = ["heading_home", "five_minutes", "delay", "departed", "arrived", "route_change", "cancelled", "emergency"];

function StatusTemplates({ ctx, items }: { ctx: Ctx; items: StatusTemplate[] }) {
  const { exec, busy } = useBusAction();
  const [type, setType] = useState<LiveStatusType>("delay");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setError(null);
    if (!message.trim()) return setError("Write the template.");
    const r = await exec("tpl", () => saveStatusTemplateAction({ campId: ctx.campId, templateId: editing ?? undefined, type, message: message.trim() }), { success: "Template saved", onProblem: (p) => (setError(problemText(p)), true) });
    if (r.ok) {
      setMessage("");
      setEditing(null);
    }
  };
  return (
    <SectionCard title="Live status templates">
      <p className="mb-3 text-sm text-muted-foreground">Volunteers pick these when posting live status. They can edit the text before posting.</p>
      {items.length ? (
        <ul className="mb-4 divide-y">
          {items.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-2 py-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">{liveTypeLabel[t.type]}</p>
                <p className="text-sm text-muted-foreground">{t.message}</p>
              </div>
              <div className="flex shrink-0">
                <Button size="sm" variant="ghost" className="min-h-11" onClick={() => { setEditing(t.id); setType(t.type); setMessage(t.message); }}>
                  Edit
                </Button>
                <ConfirmDialog
                  trigger={<Button size="icon" variant="ghost" className="size-11" aria-label={`Delete template: ${t.message}`}><Trash2Icon aria-hidden /></Button>}
                  title="Delete this template?"
                  description="Statuses already posted keep their text."
                  confirmLabel="Delete"
                  tone="destructive"
                  onConfirm={async () => (await exec(`dt-${t.id}`, () => deleteStatusTemplateAction({ campId: ctx.campId, templateId: t.id }), { success: "Template deleted" })).ok}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-4 text-sm text-muted-foreground">No templates yet.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-end">
        <PlainSelect id="st-type" label="Type" value={type} onChange={(v) => setType(v as LiveStatusType)} options={TEMPLATE_TYPES.map((t) => ({ value: t, label: liveTypeLabel[t] }))} />
        <div className="grid gap-1.5">
          <Label htmlFor="st-msg">Message</Label>
          <Input placeholder="Status message" id="st-msg" className="min-h-11" maxLength={200} value={message} onChange={(e) => setMessage(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <Button className="min-h-11" disabled={busy === "tpl"} onClick={() => void save()}>
            {editing ? "Save" : <><PlusIcon aria-hidden /> Add</>}
          </Button>
          {editing ? (
            <Button variant="outline" className="min-h-11" onClick={() => { setEditing(null); setMessage(""); }}>
              Cancel
            </Button>
          ) : null}
        </div>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-destructive">{error}</p> : null}
    </SectionCard>
  );
}
