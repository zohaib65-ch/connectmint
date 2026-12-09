"use client";

// Occurrence rows shared by the dashboard (HCL-01), the task list (HCL-04) and the staff task list (STF-05):
// title, assignee, due time, status, the leave flag with "Reassign", and the actions the API allows.

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarOffIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { TextareaField } from "@/components/forms/fields";
import { PersonField, RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import type { HcPerson, Occurrence, OccurrenceAction } from "@/lib/api/domains/home-connect/types";
import { reassignAction, staffTransitionAction, transitionAction } from "../actions";
import { fmtDate, occurrenceBadge } from "../labels";
import { newKey, PersonAvatar, useHcAction } from "./HcClient";
import { assignablePeople } from "./TaskForm";

export type OccCtx = { campId: string; detailBase: string; viewer: "household" | "staff"; online: boolean; today: string };

const actionLabel: Partial<Record<OccurrenceAction, string>> = { start: "Start", complete: "Complete", verify: "Verify", send_back: "Send back", skip: "Skip" };

export function OccurrenceList({ items, ctx, people, showAssignee = true, showDate = false }: { items: Occurrence[]; ctx: OccCtx; people?: HcPerson[]; showAssignee?: boolean; showDate?: boolean }) {
  const { exec, busy } = useHcAction();
  const [reassign, setReassign] = useState<Occurrence | null>(null);
  const [sendBack, setSendBack] = useState<Occurrence | null>(null);

  const go = (o: Occurrence, action: "start" | "complete" | "verify" | "skip") =>
    exec(
      `${o.id}:${action}`,
      () =>
        ctx.viewer === "staff" && (action === "start" || action === "complete")
          ? staffTransitionAction({ campId: ctx.campId, key: newKey(), taskId: o.taskId, occurrenceId: o.id, action, clientAt: new Date().toISOString() })
          : transitionAction({ campId: ctx.campId, key: newKey(), taskId: o.taskId, occurrenceId: o.id, action, clientAt: new Date().toISOString() }),
      { success: { start: "Started", complete: o.requiresVerification ? "Done. Sent for checking." : "Marked done", verify: "Verified", skip: "Skipped for this date" }[action] },
    );

  return (
    <>
      <ItemGroup className="gap-2">
        {items.map((o) => {
          const badge = occurrenceBadge[o.status];
          const buttons = (["start", "complete", "verify", "skip"] as const).filter((a) => o.allowedActions.includes(a));
          return (
            <Item key={o.id} variant="outline" className="flex-wrap items-start sm:flex-nowrap">
              {showAssignee ? <PersonAvatar person={o.assignee} className="mt-0.5" /> : null}
              <ItemContent className="min-w-0">
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  <Link href={`${ctx.detailBase}/${o.taskId}?occurrence=${o.id}`} className="underline-offset-4 hover:underline">
                    {o.title}
                  </Link>
                  <StatusBadge status={badge.status} label={badge.label} size="sm" />
                  {o.assigneeOnLeave ? (
                    <Badge variant="outline" className="gap-1 border-attention bg-attention-soft text-foreground">
                      <CalendarOffIcon aria-hidden className="size-3" />
                      {o.assigneeOnLeave === "approved" ? "On leave" : "Leave pending"}
                    </Badge>
                  ) : null}
                </ItemTitle>
                <ItemDescription className="flex flex-wrap gap-x-3">
                  {showAssignee ? <span>{o.assignee.name}</span> : null}
                  {showDate ? <span>{o.dueDate === ctx.today ? "Today" : fmtDate(o.dueDate, "weekday")}</span> : null}
                  {o.dueTime ? <span>Due {o.dueTime}</span> : null}
                  {o.checklist ? (
                    <span>
                      {o.checklist.items.filter((i) => i.done).length} of {o.checklist.items.length} steps
                    </span>
                  ) : null}
                  {o.requiresVerification ? <span>Needs checking</span> : null}
                </ItemDescription>
                {o.assigneeOnLeave && o.leaveNote ? <p className="text-sm text-muted-foreground">{o.leaveNote}</p> : null}
              </ItemContent>
              {buttons.length || (o.allowedActions.includes("reassign") && people) || o.allowedActions.includes("send_back") ? (
                <ItemActions className="w-full flex-wrap justify-end sm:w-auto">
                  {o.assigneeOnLeave && o.allowedActions.includes("reassign") && people ? (
                    <Button size="sm" className="min-h-11" disabled={!ctx.online} onClick={() => setReassign(o)}>
                      Reassign
                    </Button>
                  ) : null}
                  {buttons.map((a) => (
                    <Button
                      key={a}
                      size="sm"
                      variant={a === "skip" ? "ghost" : a === "verify" || a === "complete" ? "default" : "outline"}
                      className="min-h-11"
                      disabled={!ctx.online || busy !== null}
                      title={!ctx.online ? "Needs a connection" : undefined}
                      onClick={() => void go(o, a)}
                    >
                      {actionLabel[a]}
                    </Button>
                  ))}
                  {o.allowedActions.includes("send_back") ? (
                    <Button size="sm" variant="outline" className="min-h-11" disabled={!ctx.online} onClick={() => setSendBack(o)}>
                      Send back
                    </Button>
                  ) : null}
                  {!o.assigneeOnLeave && o.allowedActions.includes("reassign") && people ? (
                    <Button size="sm" variant="ghost" className="min-h-11" disabled={!ctx.online} onClick={() => setReassign(o)}>
                      Reassign
                    </Button>
                  ) : null}
                </ItemActions>
              ) : null}
            </Item>
          );
        })}
      </ItemGroup>
      {reassign && people ? <ReassignDialog occurrence={reassign} people={people} campId={ctx.campId} onClose={() => setReassign(null)} /> : null}
      {sendBack ? <SendBackDialog occurrence={sendBack} campId={ctx.campId} onClose={() => setSendBack(null)} /> : null}
    </>
  );
}

const reassignSchema = z.object({ assigneeId: z.string().min(1, "Choose someone."), scope: z.enum(["this", "future"]) });

export function ReassignDialog({ occurrence, people, campId, onClose }: { occurrence: Occurrence; people: HcPerson[]; campId: string; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof reassignSchema>>({ resolver: zodResolver(reassignSchema), defaultValues: { assigneeId: "", scope: "this" } });
  const options = assignablePeople(people).filter((p) => p.id !== occurrence.assignee.id);
  const save = form.handleSubmit(async (v) => {
    const r = await exec("reassign", () => reassignAction({ campId, key, taskId: occurrence.taskId, occurrenceId: occurrence.id, ...v }), { success: "Task reassigned. They’ve been notified." });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Reassign “${occurrence.title}”`}
      description={occurrence.assigneeOnLeave ? `${occurrence.assignee.name} is on leave on ${fmtDate(occurrence.dueDate, "long")}.` : `Currently assigned to ${occurrence.assignee.name}.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-reassign" pending={busy === "reassign"} className="min-h-11">
            Reassign
          </SubmitButton>
        </>
      }
    >
      <form id="hc-reassign" noValidate onSubmit={save} className="grid gap-5 py-2">
        <PersonField control={form.control} name="assigneeId" label="Give it to" people={options} />
        <RadioCardField
          control={form.control}
          name="scope"
          label="For"
          options={[
            { value: "this", title: `Only ${fmtDate(occurrence.dueDate, "weekday")}` },
            { value: "future", title: "This and future occurrences" },
          ]}
        />
      </form>
    </ResponsiveDialog>
  );
}

const sendBackSchema = z.object({ note: z.string().trim().min(3, "Say what needs redoing.").max(500) });

function SendBackDialog({ occurrence, campId, onClose }: { occurrence: Occurrence; campId: string; onClose: () => void }) {
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const form = useForm<z.infer<typeof sendBackSchema>>({ resolver: zodResolver(sendBackSchema), defaultValues: { note: "" } });
  const save = form.handleSubmit(async (v) => {
    const r = await exec("send_back", () => transitionAction({ campId, key, taskId: occurrence.taskId, occurrenceId: occurrence.id, action: "send_back", note: v.note }), {
      success: `Sent back to ${occurrence.assignee.name}`,
    });
    if (r.ok) onClose();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Send back"
      description={`${occurrence.assignee.name} sees your note and the task goes back to in progress.`}
      footer={
        <>
          <Button variant="outline" className="min-h-11" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton form="hc-sendback" pending={busy === "send_back"} className="min-h-11">
            Send back
          </SubmitButton>
        </>
      }
    >
      <form id="hc-sendback" noValidate onSubmit={save} className="py-2">
        <TextareaField control={form.control} name="note" label="What needs redoing" rows={3} />
      </form>
    </ResponsiveDialog>
  );
}
