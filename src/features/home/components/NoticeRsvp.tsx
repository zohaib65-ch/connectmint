"use client";

import { useState, useTransition } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toast } from "@/components/ui/toast";
import type { NoticeRsvp as Rsvp } from "@/lib/api/types";
import { formatInZone } from "@/lib/format/date";
import { useOnline } from "@/hooks/use-online";
import { rsvpNoticeAction } from "../actions";

/** Going / Not going for a notice. Never optimistic, never queued offline (rule 6). */
export function NoticeRsvp({ campId, noticeId, initial, timeZone }: { campId: string; noticeId: string; initial: Rsvp; timeZone: string }) {
  const online = useOnline();
  const [rsvp, setRsvp] = useState(initial);
  const [closedAlert, setClosedAlert] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [now] = useState(() => Date.now());
  const deadlineText = rsvp.deadline ? formatInZone(rsvp.deadline, "datetime", timeZone) : null;
  const closed = !!rsvp.deadline && Date.parse(rsvp.deadline) <= now;

  const send = (value: string[]) => {
    const response = value[0] as "going" | "not_going" | undefined;
    if (!response || response === rsvp.myResponse) return;
    const hadAnswer = !!rsvp.myResponse;
    setError(null);
    startTransition(async () => {
      const result = await rsvpNoticeAction({ campId, noticeId, response, idempotencyKey: crypto.randomUUID() });
      if (result.ok) {
        setRsvp((r) => ({ ...r, myResponse: result.data.response, goingCount: result.data.goingCount ?? r.goingCount }));
        toast.add({ title: hadAnswer ? "RSVP changed" : "RSVP sent", type: "success" });
      } else if (result.problem.code === "rsvp_closed") {
        if (result.rsvp) setRsvp(result.rsvp);
        setClosedAlert(`Replies closed on ${deadlineText ?? "the deadline"}. Your answer wasn't sent.`);
      } else {
        setError(result.problem.detail ?? "Your RSVP wasn't sent. Try again.");
      }
    });
  };

  return (
    <section
      id="rsvp"
      aria-labelledby="rsvp-title"
      className="sticky bottom-20 z-10 space-y-3 rounded-card border bg-card p-4 shadow-sm lg:static lg:shadow-none"
    >
      <h2 id="rsvp-title" className="text-base">
        Will you attend?
      </h2>
      {closedAlert ? (
        <Alert variant="destructive">
          <AlertDescription>{closedAlert}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup
          variant="outline"
          aria-label="Will you attend?"
          value={rsvp.myResponse ? [rsvp.myResponse] : []}
          onValueChange={send}
          disabled={!online || closed || !!closedAlert || pending}
        >
          <ToggleGroupItem value="going" className="h-11 px-4">
            Going
          </ToggleGroupItem>
          <ToggleGroupItem value="not_going" className="h-11 px-4">
            Not going
          </ToggleGroupItem>
        </ToggleGroup>
        {pending ? <Spinner aria-label="Sending your RSVP" /> : null}
      </div>
      <div className="space-y-1 text-sm text-muted-foreground" aria-live="polite">
        {!online ? <p>You&apos;re offline. Connect to send your RSVP.</p> : null}
        {deadlineText ? <p>{closed || closedAlert ? `Replies closed on ${deadlineText}` : `Reply by ${deadlineText}`}</p> : null}
        {typeof rsvp.goingCount === "number" ? <p className="tabular">{rsvp.goingCount} going</p> : null}
        {error ? <p className="text-destructive">{error}</p> : null}
      </div>
    </section>
  );
}
