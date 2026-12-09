"use client";

import { ReportDialog } from "@/components/shared/feeds/ReportDialog";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import type { ReportTargetType } from "@/lib/api/domains/wall/types";
import { reportContentAction } from "../actions";

const subjects: Record<ReportTargetType, string> = {
  wall_post: "post",
  wall_comment: "comment",
  message: "message",
  group_message: "message",
  feedback_idea: "idea",
  feedback_comment: "comment",
  profile: "profile",
  marketplace_listing: "listing",
};

/** ReportDialog wired to POST /camps/{campId}/reports for any target type. */
export function ReportFlow({
  campId,
  target,
  open,
  onOpenChange,
  emergencyContacts,
}: {
  campId: string;
  target: { type: ReportTargetType; id: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  emergencyContacts: EmergencyContact[];
}) {
  const subject = target ? subjects[target.type] : "post";
  return (
    <ReportDialog
      open={open && Boolean(target)}
      onOpenChange={onOpenChange}
      subject={subject}
      emergencyContacts={emergencyContacts}
      onSubmit={async (values) => {
        if (!target) return;
        const result = await reportContentAction({
          campId,
          targetType: target.type,
          targetId: target.id,
          category: values.category,
          details: values.details || undefined,
        });
        if (!result.ok) {
          throw new Error(
            result.problem.code === "duplicate"
              ? `You've already reported this ${subject}.`
              : (result.problem.detail ?? result.problem.errors?.[0]?.message ?? "Check your connection and try again."),
          );
        }
      }}
    />
  );
}
