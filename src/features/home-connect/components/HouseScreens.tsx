"use client";

// HCL-10 Recognition (give it and see the history) and household maintenance requests (kept inside the household,
// separate from camp maintenance).

import { zodResolver } from "@hookform/resolvers/zod";
import { AwardIcon, PlusIcon, WrenchIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { PersonField, RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { useOnline } from "@/hooks/use-online";
import type { HcPerson, HouseRequest, HouseRequestArea, HouseRequestStatus, Recognition, RecognitionKind } from "@/lib/api/domains/home-connect/types";
import { createHouseRequestAction, giveRecognitionAction, updateHouseRequestAction } from "../actions";
import { areaLabel, fmtDate, houseRequestBadge, priorityLabel, recognitionLabel } from "../labels";
import { newKey, PersonAvatar, PlainSelect, useHcAction } from "./HcClient";
import { assignablePeople } from "./TaskForm";

// ---- Recognition ---------------------------------------------------------------------------------------------

export function RecognitionList({ items, showStaff = true }: { items: Recognition[]; showStaff?: boolean }) {
  return (
    <ItemGroup className="gap-2">
      {items.map((r) => (
        <Item key={r.id} variant="outline" className="items-start">
          {showStaff ? <PersonAvatar person={r.staff} /> : <AwardIcon aria-hidden className="mt-1 size-5 text-brand" />}
          <ItemContent>
            <ItemTitle>
              {recognitionLabel[r.kind]}
              {showStaff ? <span className="font-normal text-muted-foreground"> for {r.staff.name}</span> : null}
            </ItemTitle>
            <p className="text-sm">“{r.message}”</p>
            <ItemDescription>
              From {r.givenBy.name} · {fmtDate(r.createdAt.slice(0, 10))}
              {r.houseNumber ? ` · House ${r.houseNumber}` : ""}
            </ItemDescription>
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}

const giveSchema = z.object({ staffId: z.string().min(1, "Choose who it’s for."), kind: z.enum(["thank_you", "above_and_beyond", "milestone"]), message: z.string().trim().min(3, "Write a short message.").max(500) });

export function RecognitionScreen({ ctx, items, people, staffId, give }: { ctx: { campId: string }; items: Recognition[]; people: HcPerson[]; staffId?: string; give: boolean }) {
  const online = useOnline();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(give);
  const staff = people.filter((p) => p.kind === "staff" && p.status === "active");
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing recognition as it was when you last loaded it. Giving recognition needs a connection." /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-56">
          <PlainSelect
            id="rec-staff"
            label="Staff member"
            value={staffId ?? "all"}
            onChange={(v) => router.push(v === "all" ? path : `${path}?staff=${v}`)}
            options={[{ value: "all", label: "Everyone" }, ...people.filter((p) => p.kind === "staff").map((p) => ({ value: p.id, label: p.name }))]}
          />
        </div>
        <Button className="min-h-11" disabled={!online || !staff.length} onClick={() => setOpen(true)}>
          <AwardIcon aria-hidden /> Give recognition
        </Button>
      </div>
      {items.length ? (
        <RecognitionList items={items} />
      ) : (
        <EmptyState icon={AwardIcon} title="No recognition yet" description="Thank your staff for good work. They see it in their workspace." />
      )}
      {open ? <GiveDialog campId={ctx.campId} staff={staff} staffId={staffId} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function GiveDialog({ campId, staff, staffId, onClose }: { campId: string; staff: HcPerson[]; staffId?: string; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof giveSchema>>({ resolver: zodResolver(giveSchema), defaultValues: { staffId: staff.some((s) => s.id === staffId) ? staffId : "", kind: "thank_you", message: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("give", () => giveRecognitionAction({ campId, key, ...v }), { success: "Recognition sent. They’ll see it in their workspace." });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Give recognition"
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-give" pending={busy === "give"} className="min-h-11">
            Send
          </SubmitButton>
        </>
      }
    >
      <form id="hc-give" noValidate onSubmit={save} className="grid gap-4 py-2">
        <PersonField control={form.control} name="staffId" label="For" people={staff.map((s) => ({ id: s.id, name: s.name }))} />
        <RadioCardField control={form.control} name="kind" label="Kind" options={(Object.keys(recognitionLabel) as RecognitionKind[]).map((k) => ({ value: k, title: recognitionLabel[k] }))} />
        <TextareaField control={form.control} name="message" label="Message" rows={3} placeholder="For example, Thank you for staying late on Friday" />
      </form>
    </ResponsiveDialog>
  );
}

// ---- Household maintenance -----------------------------------------------------------------------------------

const NEXT: Record<HouseRequestStatus, { status: HouseRequestStatus; label: string }[]> = {
  open: [
    { status: "in_progress", label: "Start" },
    { status: "cancelled", label: "Cancel" },
  ],
  in_progress: [
    { status: "done", label: "Mark done" },
    { status: "open", label: "Back to open" },
  ],
  done: [{ status: "open", label: "Reopen" }],
  cancelled: [{ status: "open", label: "Reopen" }],
};

export function HouseRequestsScreen({ ctx, status, items, people }: { ctx: { campId: string; householdId: string }; status: HouseRequestStatus | "all"; items: HouseRequest[]; people: HcPerson[] }) {
  const online = useOnline();
  const path = usePathname();
  const { exec, busy } = useHcAction();
  const [adding, setAdding] = useState(false);
  const [noting, setNoting] = useState<HouseRequest | null>(null);
  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You’re offline. Showing house repairs as they were when you last loaded them. Changes need a connection." /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <NavTabs
          label="Repair status"
          active={status}
          tabs={[
            { id: "open", label: "Open", href: path },
            { id: "in_progress", label: "In progress", href: `${path}?status=in_progress` },
            { id: "done", label: "Done", href: `${path}?status=done` },
            { id: "all", label: "All", href: `${path}?status=all` },
          ]}
        />
        <Button className="min-h-11" disabled={!online} onClick={() => setAdding(true)}>
          <PlusIcon aria-hidden /> New request
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">These stay inside your household. For camp facilities or shared areas, use camp Maintenance.</p>
      {items.length ? (
        <ItemGroup className="gap-2">
          {items.map((r) => (
            <Item key={r.id} variant="outline" className="flex-wrap items-start sm:flex-nowrap">
              <ItemContent>
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  {r.title}
                  <StatusBadge status={houseRequestBadge[r.status].status} label={houseRequestBadge[r.status].label} size="sm" />
                  {r.priority === "urgent" ? <StatusBadge status="urgent" label="Urgent" size="sm" /> : null}
                </ItemTitle>
                <ItemDescription>
                  {areaLabel[r.area]} · reported by {r.reportedBy.name} on {fmtDate(r.createdAt.slice(0, 10), "dayMonth")}
                  {r.assignee ? ` · ${r.assignee.name}` : " · not assigned"}
                </ItemDescription>
                {r.details ? <p className="text-sm">{r.details}</p> : null}
                {r.notes.length ? (
                  <ul className="mt-1 grid gap-1 text-sm text-muted-foreground">
                    {r.notes.map((n) => (
                      <li key={n.id}>
                        {n.by}: {n.text}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </ItemContent>
              <ItemActions className="w-full flex-wrap justify-end sm:w-auto">
                {NEXT[r.status].map((n) => (
                  <Button
                    key={n.status}
                    size="sm"
                    variant={n.status === "done" || n.status === "in_progress" ? "default" : "outline"}
                    className="min-h-11"
                    disabled={!online || busy !== null}
                    onClick={() => void exec(`${r.id}:${n.status}`, () => updateHouseRequestAction({ campId: ctx.campId, requestId: r.id, version: r.version, status: n.status }), { success: `${r.title}: ${houseRequestBadge[n.status].label.toLowerCase()}` })}
                  >
                    {n.label}
                  </Button>
                ))}
                <Button size="sm" variant="ghost" className="min-h-11" disabled={!online} onClick={() => setNoting(r)}>
                  Add note
                </Button>
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      ) : (
        <EmptyState icon={WrenchIcon} title={status === "open" ? "No open repairs" : "Nothing here"} description="Log things that need fixing at home and give them to a staff member." />
      )}
      {adding ? <HouseRequestDialog campId={ctx.campId} people={people} onClose={() => setAdding(false)} /> : null}
      {noting ? <NoteDialog campId={ctx.campId} request={noting} onClose={() => setNoting(null)} /> : null}
    </div>
  );
}

const houseSchema = z.object({
  title: z.string().trim().min(1, "Say what needs fixing.").max(100),
  details: z.string().max(1000),
  area: z.enum(["kitchen", "bathroom", "bedroom", "living", "outdoor", "laundry", "other"]),
  priority: z.enum(["low", "normal", "urgent"]),
  assigneeId: z.string(),
});

function HouseRequestDialog({ campId, people, onClose }: { campId: string; people: HcPerson[]; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof houseSchema>>({ resolver: zodResolver(houseSchema), defaultValues: { title: "", details: "", area: "kitchen", priority: "normal", assigneeId: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("house", () => createHouseRequestAction({ campId, key, request: { title: v.title, details: v.details || undefined, area: v.area, priority: v.priority, assigneeId: v.assigneeId || undefined } }), {
      success: "Request logged",
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New house repair"
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-house" pending={busy === "house"} className="min-h-11">
            Log request
          </SubmitButton>
        </>
      }
    >
      <form id="hc-house" noValidate onSubmit={save} className="grid gap-4 py-2">
        <TextField control={form.control} name="title" label="What needs fixing" placeholder="For example, Kitchen tap is dripping" />
        <TextareaField control={form.control} name="details" label="Details (optional)" rows={3} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField control={form.control} name="area" label="Where" options={(Object.keys(areaLabel) as HouseRequestArea[]).map((a) => ({ value: a, label: areaLabel[a] }))} />
          <SelectField control={form.control} name="priority" label="Priority" options={(["low", "normal", "urgent"] as const).map((p) => ({ value: p, label: priorityLabel[p] }))} />
        </div>
        <PersonField control={form.control} name="assigneeId" label="Give it to (optional)" people={assignablePeople(people)} />
      </form>
    </ResponsiveDialog>
  );
}

const noteSchema = z.object({ note: z.string().trim().min(1, "Write a note.").max(500) });

function NoteDialog({ campId, request, onClose }: { campId: string; request: HouseRequest; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const form = useForm<z.infer<typeof noteSchema>>({ resolver: zodResolver(noteSchema), defaultValues: { note: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("note", () => updateHouseRequestAction({ campId, requestId: request.id, version: request.version, note: v.note }), { success: "Note added" });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Note on “${request.title}”`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-note" pending={busy === "note"} className="min-h-11">
            Add note
          </SubmitButton>
        </>
      }
    >
      <form id="hc-note" noValidate onSubmit={save} className="py-2">
        <TextareaField control={form.control} name="note" label="Note" rows={3} />
      </form>
    </ResponsiveDialog>
  );
}
