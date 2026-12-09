"use client";

// BUS-13 Shift release settings: how shifts open to volunteers (mode), claim windows by group, conflict rules, a
// preview of who can claim when, and closing a window early. Assistants see it read-only.

import { PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { DatePicker, TimeSelect } from "@/components/forms/fields-advanced";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { useOnline } from "@/hooks/use-online";
import type { ReleaseMode, ReleasePreview, ReleaseSettings, ReleaseWindow } from "@/lib/api/domains/bus/types";
import { formatInZone, localDateInZone, minutesInZone, zonedToUtc } from "@/lib/format/date";
import { closeWindowAction, previewReleaseAction, saveReleaseAction } from "../../actions";
import { problemText, releaseModeLabel, windowGroupLabel } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";

type Ctx = { campId: string; timeZone: string; termId: string; termManager: boolean };
type Row = { id: string; openDate: string; openTime: string; closeDate: string; closeTime: string; group: ReleaseWindow["group"]; maxClaims: string; state: ReleaseWindow["state"] };

const hhmm = (iso: string, tz: string) => {
  const m = minutesInZone(iso, tz);
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
const MODES: ReleaseMode[] = ["fcfs", "all_at_once", "staggered", "assigned", "coordinator"];
const GROUPS: ReleaseWindow["group"][] = ["all", "tier_1", "tier_2", "early", "below_quota"];

export function ReleaseScreen({ ctx, settings }: { ctx: Ctx; settings: ReleaseSettings }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const ro = !ctx.termManager;
  const tz = ctx.timeZone;
  const [mode, setMode] = useState<ReleaseMode>(settings.mode);
  const [rows, setRows] = useState<Row[]>(() =>
    settings.windows.map((w) => ({ id: w.id, openDate: localDateInZone(w.opensAt, tz), openTime: hhmm(w.opensAt, tz), closeDate: localDateInZone(w.closesAt, tz), closeTime: hhmm(w.closesAt, tz), group: w.group, maxClaims: w.maxClaims ? String(w.maxClaims) : "", state: w.state })),
  );
  const [twoBuses, setTwoBuses] = useState(settings.conflictRules.blockTwoBuses);
  const [maxPerWeek, setMaxPerWeek] = useState(settings.conflictRules.maxPerWeek ? String(settings.conflictRules.maxPerWeek) : "");
  const [minHours, setMinHours] = useState(String(settings.conflictRules.minHoursBetween));
  const [preview, setPreview] = useState<ReleasePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const needsWindows = mode === "all_at_once" || mode === "staggered";

  const build = (): Omit<ReleaseSettings, "version"> | null => {
    setError(null);
    if (needsWindows && !rows.length) return setError("Add at least one claim window for this mode."), null;
    for (const [i, r] of rows.entries()) {
      if (!r.openDate || !r.openTime || !r.closeDate || !r.closeTime) return setError(`Window ${i + 1}: set when it opens and closes.`), null;
      if (`${r.closeDate}T${r.closeTime}` <= `${r.openDate}T${r.openTime}`) return setError(`Window ${i + 1}: it must close after it opens.`), null;
      if (r.maxClaims && !/^\d+$/.test(r.maxClaims)) return setError(`Window ${i + 1}: the claim limit is a whole number.`), null;
    }
    if (maxPerWeek && !/^\d+$/.test(maxPerWeek)) return setError("Shifts per week is a whole number."), null;
    if (!/^\d+$/.test(minHours) || Number(minHours) > 24) return setError("Hours between shifts runs from 0 to 24."), null;
    return {
      mode,
      windows: needsWindows
        ? rows.map((r) => ({ id: r.id, opensAt: zonedToUtc(r.openDate, r.openTime, tz), closesAt: zonedToUtc(r.closeDate, r.closeTime, tz), group: r.group, maxClaims: r.maxClaims ? Number(r.maxClaims) : undefined, state: r.state }))
        : [],
      conflictRules: { blockOverlap: true, blockTwoBuses: twoBuses, blockBlackouts: true, maxPerWeek: maxPerWeek ? Number(maxPerWeek) : undefined, minHoursBetween: Number(minHours) },
    };
  };
  const onProblem = (p: Parameters<typeof problemText>[0]) => (setError(problemText(p)), true);
  const set = (i: number, patch: Partial<Row>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Changes need a connection." /> : null}
      {ro ? (
        <Alert>
          <AlertDescription>You can view release settings. Only the Bus Duty Coordinator or a camp admin can change them.</AlertDescription>
        </Alert>
      ) : null}
      <fieldset disabled={ro} className="grid gap-6">
        <SectionCard title="How shifts open">
          <RadioGroup value={mode} onValueChange={(v) => setMode(v as ReleaseMode)} aria-label="Release mode" className="grid gap-2 md:grid-cols-2">
            {MODES.map((m) => (
              <Label key={m} className="flex min-h-11 items-start gap-3 rounded-md border p-3 has-[[data-checked]]:border-primary">
                <RadioGroupItem value={m} className="mt-1" />
                <span>
                  <span className="block font-medium">{releaseModeLabel[m].title}</span>
                  <span className="block text-sm font-normal text-muted-foreground">{releaseModeLabel[m].description}</span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </SectionCard>

        {needsWindows ? (
          <SectionCard
            title="Claim windows"
            action={!ro ? <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => setRows([...rows, { id: `new-${newKey()}`, openDate: "", openTime: "19:00", closeDate: "", closeTime: "21:00", group: mode === "staggered" ? "tier_1" : "all", maxClaims: "", state: "upcoming" }])}><PlusIcon aria-hidden /> Add window</Button> : undefined}
          >
            <p className="mb-3 text-sm text-muted-foreground">Times are in camp time ({tz}).</p>
            {rows.length ? (
              <ul className="grid gap-3">
                {rows.map((r, i) => (
                  <li key={r.id} className="grid gap-3 rounded-md border p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">Window {i + 1}</span>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={r.state === "open" ? "approved" : r.state === "closed" ? "expired" : "pending"} label={r.state === "open" ? "Open now" : r.state === "closed" ? "Closed" : "Upcoming"} size="sm" />
                        {!ro && r.state === "open" ? (
                          <ConfirmDialog
                            trigger={<Button type="button" size="sm" variant="outline" className="min-h-11">Close now</Button>}
                            title="Close this window now?"
                            description="Volunteers in this group can't claim until the next window opens. Claims already made stay."
                            confirmLabel="Close window"
                            onConfirm={async () => (await exec(`cw-${r.id}`, () => closeWindowAction({ campId: ctx.campId, termId: ctx.termId, windowId: r.id }), { success: "Window closed", onOk: () => set(i, { state: "closed" }) })).ok}
                          />
                        ) : null}
                        {!ro && r.state !== "open" ? (
                          <Button type="button" size="icon" variant="ghost" className="size-11" aria-label={`Remove window ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                            <Trash2Icon aria-hidden />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <div className="grid gap-1.5">
                        <Label htmlFor={`w-od-${i}`}>Opens</Label>
                        <DatePicker id={`w-od-${i}`} value={r.openDate} onChange={(v) => set(i, { openDate: v })} />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`w-ot-${i}`}>At</Label>
                        <TimeSelect id={`w-ot-${i}`} value={r.openTime} onChange={(v) => set(i, { openTime: v })} />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`w-cd-${i}`}>Closes</Label>
                        <DatePicker id={`w-cd-${i}`} value={r.closeDate} onChange={(v) => set(i, { closeDate: v })} />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`w-ct-${i}`}>At</Label>
                        <TimeSelect id={`w-ct-${i}`} value={r.closeTime} onChange={(v) => set(i, { closeTime: v })} />
                      </div>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <PlainSelect id={`w-g-${i}`} label="Who can claim" value={r.group} onChange={(v) => set(i, { group: v as Row["group"] })} options={GROUPS.map((g) => ({ value: g, label: windowGroupLabel[g] ?? g }))} />
                      <div className="grid gap-1.5">
                        <Label htmlFor={`w-m-${i}`}>Claim limit (optional)</Label>
                        <Input placeholder="No limit" id={`w-m-${i}`} inputMode="numeric" className="min-h-11" value={r.maxClaims} onChange={(e) => set(i, { maxClaims: e.target.value })} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No windows yet.</p>
            )}
          </SectionCard>
        ) : null}

        <SectionCard title="Conflict rules">
          <ul className="mb-3 list-disc ps-5 text-sm text-muted-foreground">
            <li>Overlapping shifts are always blocked.</li>
            <li>Shifts on blackout days are always blocked.</li>
          </ul>
          <div className="grid gap-3 sm:grid-cols-2">
            <Label className="flex min-h-11 items-center gap-3 sm:col-span-2">
              <Switch checked={twoBuses} onCheckedChange={(v) => setTwoBuses(Boolean(v))} /> Block two buses on the same run
            </Label>
            <div className="grid gap-1.5">
              <Label htmlFor="cr-week">Most shifts per week (optional)</Label>
              <Input placeholder="No limit" id="cr-week" inputMode="numeric" className="min-h-11" value={maxPerWeek} onChange={(e) => setMaxPerWeek(e.target.value)} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="cr-gap">Hours between shifts</Label>
              <Input placeholder="0" id="cr-gap" inputMode="numeric" className="min-h-11" value={minHours} onChange={(e) => setMinHours(e.target.value)} />
            </div>
          </div>
        </SectionCard>
      </fieldset>

      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {preview ? (
        <SectionCard title="Preview">
          {preview.windows.length ? (
            <ul className="divide-y">
              {preview.windows.map((w, i) => (
                <li key={i} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                  <span>
                    <span className="font-medium">{windowGroupLabel[w.group] ?? w.group}</span> · {formatInZone(w.opensAt, "datetime", tz)} to {formatInZone(w.closesAt, "datetime", tz)}
                  </span>
                  <span className="tabular-nums">{w.eligibleHouseholds} households</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">{mode === "fcfs" ? "Every open shift can be claimed by any eligible volunteer straight away." : "Volunteers don't claim; the coordinator assigns every shift."}</p>
          )}
        </SectionCard>
      ) : null}

      {!ro ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            className="min-h-11"
            disabled={busy === "prev"}
            onClick={() => {
              const s = build();
              if (s) void exec("prev", () => previewReleaseAction({ campId: ctx.campId, termId: ctx.termId, settings: s }), { refresh: false, onOk: setPreview, onProblem });
            }}
          >
            Preview
          </Button>
          <Button
            className="min-h-11"
            disabled={busy === "save" || !online}
            onClick={() => {
              const s = build();
              if (s) void exec("save", () => saveReleaseAction({ campId: ctx.campId, termId: ctx.termId, settings: s, version: settings.version }), { success: "Release settings saved", onProblem });
            }}
          >
            Save settings
          </Button>
        </div>
      ) : null}
    </div>
  );
}
