"use client";

import { AlertTriangleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { EventDetail, StageKey } from "@/lib/api/domains/events/types";
import { decideStageAction } from "../actions";
import { stageName } from "../labels";
import { reviewCommentSchema } from "../schemas";

/** "Your review": comment plus Approve stage / Return for revision for the active stage's reviewer. */
export function ReviewDecisionPanel({ campId, event: e }: { campId: string; event: EventDetail }) {
  const router = useRouter();
  const [stage, setStage] = useState<StageKey>(e.viewer.reviewableStages[0]!);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [raceAlert, setRaceAlert] = useState<string | null>(null);
  const self = e.viewer.submittedCurrentRound;

  const decide = async (decision: "approve" | "return") => {
    const parsed = reviewCommentSchema(decision === "return").safeParse(comment);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the comment.");
      return false;
    }
    setError(null);
    const res = await decideStageAction(campId, e.id, stage, { decision, comment: comment.trim() || undefined }, e.version);
    if (!res.ok) {
      const p = res.problem;
      if (p.code === "already_decided" || p.code === "stage_not_active") setRaceAlert(`${p.detail ?? "Someone already decided this stage, or the event was returned."} Here is the latest status.`);
      else if (p.status === 422) {
        setError(p.errors?.[0]?.message ?? p.detail ?? "Check the comment.");
        return false;
      } else if (p.status === 412) toast.add({ title: "This event changed a moment ago. Check the latest status.", type: "error" });
      else if (p.status === 403) toast.add({ title: p.detail ?? "You can't decide this stage.", type: "error" });
      else toast.add({ title: "Your decision wasn't saved. Try again.", type: "error" });
      router.refresh();
      return;
    }
    if (decision === "return") toast.add({ title: "Event returned for revision", type: "success" });
    else {
      toast.add({ title: `${stageName[stage]} review approved`, type: "success" });
      if (res.data.status === "approved") toast.add({ title: "Event approved. The budget is reserved.", type: "success" });
    }
    setComment("");
    router.refresh();
  };

  return (
    <SectionCard title="Your review">
      <div className="space-y-3">
        {raceAlert ? (
          <Alert variant="destructive">
            <AlertTriangleIcon aria-hidden />
            <AlertDescription>{raceAlert}</AlertDescription>
          </Alert>
        ) : null}
        {e.viewer.reviewableStages.length > 1 ? (
          <div className="flex gap-2" role="group" aria-label="Stage to decide">
            {e.viewer.reviewableStages.map((s) => (
              <Button key={s} size="sm" variant={s === stage ? "default" : "outline"} aria-pressed={s === stage} onClick={() => setStage(s)}>
                {stageName[s]}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-sm">{stageName[stage]} review</p>
        )}
        <Field data-invalid={Boolean(error)}>
          <FieldLabel htmlFor="review-comment">Comment</FieldLabel>
          <Textarea placeholder="Add a comment for the organizer" id="review-comment" rows={4} value={comment} aria-invalid={Boolean(error)} onChange={(ev) => setComment(ev.target.value)} disabled={self} />
          <FieldDescription>Required when you return the event. The owner sees it.</FieldDescription>
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
        {self ? (
          <p className="text-[13px] text-muted-foreground">You submitted this event, so another reviewer must decide this stage.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <OnlineOnly reason="Approval needs a connection.">
              <ConfirmDialog
                trigger={<Button>Approve stage</Button>}
                title={`Approve ${stageName[stage].toLowerCase()} review?`}
                description="Your decision is recorded with your name and time."
                confirmLabel="Approve stage"
                onConfirm={() => decide("approve")}
              />
            </OnlineOnly>
            <OnlineOnly reason="Approval needs a connection.">
              <ConfirmDialog
                trigger={<Button variant="outline">Return for revision</Button>}
                title="Return this event for revision?"
                description="The owner can edit it and resubmit. Other pending reviews stop."
                confirmLabel="Return event"
                tone="destructive"
                onConfirm={() => {
                  const parsed = reviewCommentSchema(true).safeParse(comment);
                  if (!parsed.success) {
                    setError(parsed.error.issues[0]?.message ?? "Check the comment.");
                    return true;
                  }
                  return decide("return");
                }}
              />
            </OnlineOnly>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
