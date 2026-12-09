import type { StatusKey } from "@/components/shared/display/status";
import type { EffectiveSettings, IdeaStatus } from "@/lib/api/domains/feedback/types";

export const ideaStatus: Record<IdeaStatus, { status: StatusKey; label: string }> = {
  open: { status: "open", label: "Open" },
  under_review: { status: "under_review", label: "Under review" },
  planned: { status: "planned", label: "Planned" },
  in_progress: { status: "in_progress", label: "In progress" },
  done: { status: "done", label: "Done" },
  declined: { status: "declined", label: "Declined" },
  merged: { status: "merged", label: "Merged" },
};

export const ideaStatusOptions = (Object.keys(ideaStatus) as IdeaStatus[]).map((value) => ({ value, label: ideaStatus[value].label }));

/** The one-line explanation of the camp's voting rules. */
export function votingRulesText(s: EffectiveSettings) {
  const who = s.unit === "household" ? "One vote per household on each idea" : "One vote per person on each idea";
  const kind = s.voteType === "up_down" ? ", up or down" : "";
  const limit = s.maxOpenVotes === null ? "" : `. You have ${s.votesRemaining ?? 0} of ${s.maxOpenVotes} votes left`;
  const own = s.allowSelfVote ? "" : "; you can't vote on your own ideas";
  return `${who}${kind}${own}${limit}.`;
}
