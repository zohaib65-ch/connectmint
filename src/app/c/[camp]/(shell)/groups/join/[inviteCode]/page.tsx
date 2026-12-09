import type { Metadata } from "next";
import { SectionGate } from "@/components/layout/SectionGate";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getInvitePreview } from "@/features/groups/api";
import { InvitePreviewCard } from "@/features/groups/components/InvitePreviewCard";

export const metadata: Metadata = { title: "Group invite" };

/** GRP-07 Invite link landing (from a shared link or a scanned QR code). */
export default function GroupInvitePage({ params }: { params: Promise<{ camp: string; inviteCode: string }> }) {
  return (
    <SectionGate params={params} section="groups">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const { inviteCode } = await params;
        const res = await getInvitePreview(ctx.camp.campId, inviteCode);
        if (!res.ok) {
          const p = res.problem;
          if (p.status === 404) return <PermissionDenied reason="This invite link doesn't work. It may have been reset, or it's for another community." backHref={`${base}/groups`} backLabel="Back to groups" />;
          if (p.status === 410) return <PermissionDenied reason={p.detail ?? "This invite link doesn't work anymore. Ask a group admin for a new one."} backHref={`${base}/groups`} backLabel="Back to groups" />;
          if (p.status === 403) return <PermissionDenied reason={p.detail ?? "You can't join groups."} backHref={`${base}/groups`} backLabel="Back to groups" />;
          return <ErrorState title="We couldn't check this invite" description="Check your connection and try again." requestId={p.requestId} />;
        }
        return <InvitePreviewCard campId={ctx.camp.campId} base={base} code={inviteCode} preview={res.data} />;
      }}
    </SectionGate>
  );
}
