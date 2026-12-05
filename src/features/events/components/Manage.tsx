"use client";

import { ChevronDownIcon, ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { ReactNode } from "react";
import type { EventDetail, LifecycleAction } from "@/lib/api/domains/events/types";
import type { Problem } from "@/lib/api/problem";
import { formatMoney } from "@/lib/format/money";
import { cancelEventAction, lifecycleAction, publishEventAction, volunteerSignUpAction, volunteerWithdrawAction } from "../actions";
import { ControlledConfirm } from "./common";

const OFFLINE = "Connect to change your registration.";

function lifecycleProblem(p: Problem, router: ReturnType<typeof useRouter>) {
  if (p.status === 412) toast.add({ title: "This event changed a moment ago. Check the latest status.", type: "error" });
  else toast.add({ title: p.status >= 500 ? "That didn't work. Try again." : (p.detail ?? p.title), type: "error" });
  router.refresh();
}

export function VolunteerRoleList({ campId, event: e }: { campId: string; event: EventDetail }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (!e.volunteerRoles.length) return null;
  const canSign = e.viewer.isResident && e.status === "published";
  return (
    <SectionCard title="Volunteer">
      <ul className="divide-y">
        {e.volunteerRoles.map((r) => {
          const left = r.places - r.filled;
          return (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="font-medium">{r.name}</p>
                <p className="text-sm text-muted-foreground tabular">{left === 0 ? `Full (${r.places} places)` : `${left} of ${r.places} places left`}</p>
              </div>
              {r.viewerSignedUp ? (
                <ConfirmDialog
                  trigger={<Button variant="outline" size="sm" disabled={!canSign}>Withdraw</Button>}
                  title={`Withdraw from ${r.name}?`}
                  description="Your place goes back to the list for someone else."
                  confirmLabel="Withdraw"
                  onConfirm={async () => {
                    const res = await volunteerWithdrawAction(campId, e.id, r.id);
                    if (!res.ok) return lifecycleProblem(res.problem, router);
                    toast.add({ title: "You've withdrawn", type: "success" });
                    router.refresh();
                  }}
                />
              ) : canSign && left > 0 ? (
                <OnlineOnly reason={OFFLINE}>
                  <Button
                    size="sm"
                    disabled={pending}
                    aria-busy={busy === r.id}
                    onClick={() => {
                      setBusy(r.id);
                      startTransition(async () => {
                        const res = await volunteerSignUpAction(campId, e.id, r.id);
                        setBusy(null);
                        if (!res.ok) {
                          toast.add({ title: res.problem.code === "slot_full" ? "This role filled up a moment ago. Pick another role." : (res.problem.detail ?? res.problem.title), type: "error" });
                          router.refresh();
                          return;
                        }
                        toast.add({ title: "You're signed up", type: "success" });
                        router.refresh();
                      });
                    }}
                  >
                    {busy === r.id ? <Spinner aria-hidden /> : null}
                    Sign up
                  </Button>
                </OnlineOnly>
              ) : null}
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}

export function ManagerMenu({ base, campId, event: e, registeredHouseholds }: { base: string; campId: string; event: EventDetail; registeredHouseholds: number }) {
  const router = useRouter();
  const [cancelOpen, setCancelOpen] = useState(false);
  const canCancel = e.viewer.canManage && (e.status === "approved" || e.status === "published");
  if (!e.viewer.canManage && !e.viewer.canViewApproval && !e.viewer.canCheckIn) return null;
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          Manage event
          <ChevronDownIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {e.viewer.canEdit ? <DropdownMenuItem render={<Link href={`${base}/events/${e.id}/edit`} />}>Edit event</DropdownMenuItem> : null}
          {e.viewer.canViewApproval ? <DropdownMenuItem render={<Link href={`${base}/events/${e.id}/approval`} />}>Approval</DropdownMenuItem> : null}
          {e.viewer.canCheckIn ? <DropdownMenuItem render={<Link href={`${base}/events/${e.id}/attendees`} />}>Attendees</DropdownMenuItem> : null}
          {e.viewer.canCheckIn ? <DropdownMenuItem render={<Link href={`${base}/events/${e.id}/check-in`} />}>Check-in</DropdownMenuItem> : null}
          {canCancel ? (
            <DropdownMenuItem variant="destructive" onClick={() => setCancelOpen(true)}>
              Cancel event
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <CancelEventDialog open={cancelOpen} onOpenChange={setCancelOpen} campId={campId} event={e} registeredHouseholds={registeredHouseholds} onDone={() => router.refresh()} />
    </>
  );
}

function CancelEventDialog({
  open,
  onOpenChange,
  campId,
  event: e,
  registeredHouseholds,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  event: EventDetail;
  registeredHouseholds: number;
  onDone: () => void;
}) {
  const router = useRouter();
  return (
    <ControlledConfirm
      open={open}
      onOpenChange={onOpenChange}
      title="Cancel this event?"
      description={`${registeredHouseholds} registered ${registeredHouseholds === 1 ? "household is" : "households are"} told it's cancelled, tickets stop working and the reserved budget is released.`}
      confirmLabel="Cancel event"
      tone="destructive"
      reason={{ label: "Reason for registrants", min: 10, max: 500, message: "Tell registrants why the event is cancelled (10 to 500 characters)." }}
      onConfirm={async (reason) => {
        const res = await cancelEventAction(campId, e.id, reason ?? "", e.version);
        if (!res.ok) {
          lifecycleProblem(res.problem, router);
          return;
        }
        toast.add({ title: "Event cancelled", type: "success" });
        onDone();
      }}
    />
  );
}

export type LifecycleProps = {
  campId: string;
  base: string;
  event: EventDetail;
  ended: boolean;
  isFinance: boolean;
  isAdmin: boolean;
  registeredHouseholds: number;
  reconcileUrl?: string;
};

/** The next lifecycle step for the event's status (EVT-05, and the closeout panel on EVT-03). */
export function LifecycleActions(p: LifecycleProps) {
  const router = useRouter();
  const e = p.event;
  const [cancelOpen, setCancelOpen] = useState(false);
  const online = useOnline();
  const fin = p.isFinance || p.isAdmin;
  const reserved = e.budget?.state === "reserved" ? e.budget.reserved : undefined;
  const run = (action: LifecycleAction, success: string) => async () => {
    const res = await lifecycleAction(p.campId, e.id, action, e.version);
    if (!res.ok) return lifecycleProblem(res.problem, router);
    toast.add({ title: success, type: "success" });
    router.refresh();
  };
  const items: ReactNode[] = [];
  const offline = "Lifecycle actions need a connection.";

  if ((e.status === "committee_review" || e.status === "parallel_review") && e.viewer.canManage)
    items.push(
      <ConfirmDialog
        key="withdraw"
        trigger={<Button variant="outline">Withdraw submission</Button>}
        title="Withdraw this event from review?"
        description="It goes back to draft and every review starts again when you resubmit."
        confirmLabel="Withdraw"
        onConfirm={run("withdraw", "Submission withdrawn")}
      />,
    );
  if (e.status === "in_revision" && e.viewer.canEdit) items.push(<ButtonLink key="edit" href={`${p.base}/events/${e.id}/edit`}>Edit and resubmit</ButtonLink>);
  if (e.status === "draft" && e.viewer.canEdit) items.push(<ButtonLink key="draft" href={`${p.base}/events/${e.id}/edit`}>Edit event</ButtonLink>);
  if (e.status === "approved" && e.viewer.canPublish)
    items.push(
      <ConfirmDialog
        key="publish"
        trigger={<Button>Publish event</Button>}
        title="Publish this event?"
        description="Residents in the audience can see it and register."
        confirmLabel="Publish event"
        onConfirm={async () => {
          const res = await publishEventAction(p.campId, e.id, "approved", e.version);
          if (!res.ok) return lifecycleProblem(res.problem, router);
          toast.add({ title: "Event published", type: "success" });
          router.refresh();
        }}
      />,
    );
  if (e.status === "published" && p.ended && e.viewer.canManage)
    items.push(
      <ConfirmDialog
        key="complete"
        trigger={<Button>Mark completed</Button>}
        title="Mark this event as completed?"
        description="Attendance is kept. Budget closeout or archiving comes next."
        confirmLabel="Mark completed"
        onConfirm={run("complete", "Event marked as completed")}
      />,
    );
  if (e.status === "completed" && reserved && fin)
    items.push(
      <ConfirmDialog
        key="closeout"
        trigger={<Button>Start closeout</Button>}
        title="Start the financial closeout?"
        description="Finance reconciles the event's commitments against actual spending before it's archived."
        confirmLabel="Start closeout"
        onConfirm={run("closeout/start", "Financial closeout started")}
      />,
    );
  if (e.status === "completed" && !reserved && e.viewer.canManage)
    items.push(
      <ConfirmDialog
        key="archive"
        trigger={<Button>Archive event</Button>}
        title="Archive this event?"
        description="It leaves the managing list. Its history and attendance are kept."
        confirmLabel="Archive event"
        onConfirm={run("archive", "Event archived")}
      />,
    );
  if (e.status === "financial_closeout" && fin) {
    const reconciled = e.closeout?.reconciled ?? false;
    items.push(
      <span key="finish" className="inline-flex flex-col items-start gap-1">
        <ConfirmDialog
          trigger={<Button disabled={!reconciled}>Finish closeout and archive</Button>}
          title="Finish closeout and archive this event?"
          description={`The unused reservation of ${reserved ? formatMoney(reserved) : "the budget"} is released.`}
          confirmLabel="Finish closeout"
          onConfirm={run("closeout/finish", "Closeout finished and event archived")}
        />
        {!reconciled ? <span className="text-[13px] text-muted-foreground">Commitments and actuals don&apos;t match yet. Reconcile them in finance reports first.</span> : null}
      </span>,
    );
  }
  if ((e.status === "financial_closeout" || (e.status === "completed" && reserved)) && fin && p.reconcileUrl)
    items.push(
      <Link key="reconcile" className="inline-flex items-center gap-1 text-sm underline" href={p.reconcileUrl}>
        Reconcile in finance reports
        <ExternalLinkIcon aria-hidden className="size-3.5" />
      </Link>,
    );
  if ((e.status === "approved" || e.status === "published") && e.viewer.canManage)
    items.push(
      <Button key="cancel" variant="ghost" className="text-destructive" onClick={() => setCancelOpen(true)}>
        Cancel event
      </Button>,
    );

  if (!items.length) return null;
  return (
    <SectionCard title={e.status === "completed" || e.status === "financial_closeout" ? "Closeout" : "Next steps"}>
      <div className="flex flex-col items-start gap-2">
        {online ? items : <p className="text-sm text-muted-foreground">You&apos;re offline. {offline}</p>}
      </div>
      <CancelEventDialog open={cancelOpen} onOpenChange={setCancelOpen} campId={p.campId} event={e} registeredHouseholds={p.registeredHouseholds} onDone={() => router.refresh()} />
    </SectionCard>
  );
}
