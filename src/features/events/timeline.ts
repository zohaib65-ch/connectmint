// Maps the approval response onto the shared ApprovalTimeline stages (docs/screens.md EVT-05).
import type { Stage as TimelineStage, StageState as TLState } from "@/components/shared/data/timelines";
import type { ApprovalRound, EventStatus, Stage } from "@/lib/api/domains/events/types";
import { stageName } from "./labels";

const ORDER: EventStatus[] = ["approved", "published", "completed", "financial_closeout", "archived"];

function stageRows(s: Stage, active: boolean): TimelineStage[] {
  const label = `${stageName[s.key]} review`;
  if (s.state === "skipped") return [{ id: s.key, label, state: "done", comment: `Not needed. ${s.skipReason ?? ""}`.trim() }];
  const map: Record<Stage["state"], TLState> = { not_started: "upcoming", in_review: active ? "current" : "upcoming", approved: "done", returned: "rejected", skipped: "done" };
  if (s.key === "committee" && s.required?.length) {
    return s.required.map((r) => {
      const d = s.decisions.find((x) => x.committeeId === r.committeeId);
      return {
        id: `committee-${r.committeeId}`,
        label: `${label}: ${r.committeeName}`,
        state: d ? (d.decision === "approve" ? "done" : "rejected") : s.state === "in_review" && active ? "current" : "upcoming",
        actor: d ? d.reviewer.name : `Waiting for ${r.chair.name}`,
        at: d?.decidedAt,
        comment: d?.comment,
      };
    });
  }
  const d = s.decisions.at(-1);
  return [
    {
      id: s.key,
      label,
      state: map[s.state],
      actor: d?.reviewer.name,
      at: d?.decidedAt,
      comment: d?.comment ?? (s.stoppedBy ? `Returned by ${stageName[s.stoppedBy]} review` : undefined),
    },
  ];
}

export function timelineFor(round: ApprovalRound | undefined, status: EventStatus, current: boolean): TimelineStage[] {
  const rows: TimelineStage[] = [];
  rows.push({ id: "draft", label: "Draft", state: round ? "done" : "current", actor: round?.submittedBy.name, at: round?.submittedAt, comment: round ? "Submitted for review" : undefined });
  if (!round) return rows;
  const [committee, ...parallel] = round.stages;
  if (committee) rows.push(...stageRows(committee, current));
  if (parallel.length)
    rows.push({ id: "parallel", label: "Finance and facility review", state: "upcoming", parallel: parallel.flatMap((s) => stageRows(s, current)) });
  if (!current) return rows;
  const reached = ORDER.indexOf(status);
  const labels: Record<string, string> = { approved: "Approved", published: "Published", completed: "Completed", financial_closeout: "Financial closeout", archived: "Archived" };
  ORDER.forEach((key, i) => {
    rows.push({
      id: key,
      label: labels[key]!,
      state: status === "cancelled" ? "upcoming" : reached < 0 ? "upcoming" : i < reached ? "done" : i === reached ? (key === "archived" ? "done" : "current") : "upcoming",
    });
  });
  if (status === "cancelled") rows.push({ id: "cancelled", label: "Cancelled", state: "rejected" });
  return rows;
}
