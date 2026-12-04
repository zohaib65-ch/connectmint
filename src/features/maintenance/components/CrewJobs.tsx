"use client";

import { ClipboardListIcon, EllipsisIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { MaintenanceRequest, RequestQueue } from "@/lib/api/domains/maintenance/types";
import { statusAction } from "../actions";
import { describeAccessTimes } from "../labels";
import { LocationChip, RequestBadges, useLiveRefresh, visitText } from "./common";
import { conflictMessage, useRequestDialogs } from "./RequestDialogs";

const emptyCopy: Record<string, { title: string; description: string }> = {
  today: {
    title: "Jobs scheduled for today show here",
    description: "You have nothing scheduled today. Check Open for other assigned jobs.",
  },
  open: { title: "Jobs assigned to you show here", description: "You have no open jobs right now." },
  awaiting: { title: "Jobs waiting for parts or access show here", description: "Nothing is waiting right now." },
  completed: {
    title: "Jobs you finished in the last 30 days show here",
    description: "You haven't completed any jobs in the last 30 days.",
  },
};

const OFFLINE = "You're offline. Connect to update this job. Status changes aren't saved offline.";

/** MNT-05 job cards with the next likely step. Never optimistic, never queued. */
export function CrewJobs({
  campId,
  base,
  timeZone,
  meId,
  queue,
  items,
}: {
  campId: string;
  base: string;
  timeZone: string;
  meId: string;
  queue: RequestQueue;
  items: MaintenanceRequest[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [changed, setChanged] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<string | null>(null);
  const flag = (id: string, msg: string) => setChanged((c) => ({ ...c, [id]: msg }));
  const dialogs = useRequestDialogs({ campId, timeZone, crew: [] }, (msg, r) => r && flag(r.id, msg));
  useLiveRefresh("maintenance:queue", (data) => {
    if (data.assigneeId === meId && typeof data.reference === "string" && data.statusLabel === "Assigned") {
      toast.add({ title: `New job assigned: ${data.reference}`, type: "info" });
    }
  });
  // A changed card is removed after 5 seconds (or on dismiss).
  useEffect(() => {
    const ids = Object.keys(changed);
    if (!ids.length) return;
    const t = window.setTimeout(() => setChanged({}), 5000);
    return () => window.clearTimeout(t);
  }, [changed]);

  const start = async (r: MaintenanceRequest) => {
    setPending(r.id);
    const res = await statusAction(campId, r.id, { to: "in_progress", photoUploadIds: [] }, r.version);
    setPending(null);
    if (res.ok) {
      toast.add({ title: "Job started", type: "success" });
      router.refresh();
      return;
    }
    flag(
      r.id,
      conflictMessage(res.problem)
        ? `This job changed: ${res.problem.detail ?? "review it and try again."}`
        : (res.problem.detail ?? "The job wasn't updated. Try again."),
    );
    router.refresh();
  };

  const shown = items;
  const flaggedGone = Object.keys(changed).filter((id) => !items.some((r) => r.id === id));
  if (!shown.length && !flaggedGone.length) {
    const e = emptyCopy[queue] ?? emptyCopy.open!;
    return <EmptyState icon={ClipboardListIcon} title={e.title} description={e.description} />;
  }
  return (
    <div className="flex flex-col gap-4">
      {flaggedGone.map((id) => (
        <Alert key={id} className="border-attention bg-attention-soft">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground">
            {changed[id]}
            <Button
              variant="outline"
              size="sm"
              className="h-11"
              onClick={() => setChanged((c) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== id)))}
            >
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      ))}
      <ul aria-label="My jobs" className="flex flex-col gap-4">
        {shown.map((r) => {
          const canStart = r.allowedTransitions.includes("in_progress") && (r.status === "assigned" || r.status === "reopened");
          const canComplete = r.allowedTransitions.includes("completed");
          const canWait = r.allowedTransitions.includes("awaiting_parts_or_access");
          const visit = visitText(r.scheduledVisit, timeZone);
          return (
            <li key={r.id}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center gap-2 font-heading">
                    <span className="tabular">{r.reference}</span>
                    <span>{r.category.name}</span>
                    <LocationChip request={r} />
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-sm">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <RequestBadges request={r} urgency priority />
                    {r.unreadCount ? <Badge variant="secondary">{r.unreadCount} unread</Badge> : null}
                  </span>
                  <p>{visit ? `Visit ${visit}` : "Not scheduled"}</p>
                  <p className="text-muted-foreground">Access: {describeAccessTimes(r.accessTimes)}</p>
                  {changed[r.id] ? (
                    <Alert className="border-attention bg-attention-soft">
                      <AlertDescription className="text-foreground">{changed[r.id]}</AlertDescription>
                    </Alert>
                  ) : null}
                  {!online && (canStart || canComplete) ? <p className="text-[13px] text-muted-foreground">{OFFLINE}</p> : null}
                </CardContent>
                <CardFooter className="flex flex-col gap-2 sm:flex-row">
                  {canStart ? (
                    <SubmitButton
                      type="button"
                      pending={pending === r.id}
                      disabled={!online}
                      className="h-11 w-full sm:w-auto"
                      onClick={() => start(r)}
                    >
                      Start job
                    </SubmitButton>
                  ) : canComplete ? (
                    <Button
                      className="h-11 w-full sm:w-auto"
                      disabled={!online}
                      onClick={() => dialogs.open({ kind: "status", preset: "completed" }, r)}
                    >
                      Mark complete
                    </Button>
                  ) : null}
                  <ButtonLink href={`${base}/maintenance/${r.id}`} variant="outline" className="h-11 w-full sm:w-auto">
                    Open job<span className="sr-only"> {r.reference}</span>
                  </ButtonLink>
                  {canWait ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" className="h-11 w-full sm:w-auto" disabled={!online} />}>
                        <EllipsisIcon aria-hidden />
                        More<span className="sr-only"> actions for {r.reference}</span>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          className="min-h-11"
                          onClick={() => dialogs.open({ kind: "status", preset: "awaiting_parts_or_access" }, r)}
                        >
                          Waiting for parts or access
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </CardFooter>
              </Card>
            </li>
          );
        })}
      </ul>
      {dialogs.element}
    </div>
  );
}
