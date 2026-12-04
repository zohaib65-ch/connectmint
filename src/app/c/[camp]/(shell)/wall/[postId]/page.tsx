import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getWallPost } from "@/features/wall/api";
import { PostScreen } from "@/features/wall/components/PostScreen";
import { RetryError } from "@/features/wall/components/RetryError";
import { wallCtx } from "@/features/wall/ctx.server";

export const metadata: Metadata = { title: "Post" };

/** WAL-02: one post with its threaded comments. */
export default function WallPostPage({ params }: { params: Promise<{ camp: string; postId: string }> }) {
  return (
    <SectionGate params={params} section="wall">
      {async (resolved) => {
        const { postId } = await params;
        const ctx = await wallCtx(resolved);
        const result = await getWallPost(ctx.campId, postId.slice(0, 80));
        const back = `/c/${ctx.slug}/wall`;
        return (
          <>
            <OfflineBanner />
            <PageHeader title="Post" breadcrumbs={[{ label: "Social wall", href: back }, { label: "Post" }]} />
            {result.ok ? (
              <PostScreen ctx={ctx} post={result.data.post} comments={result.data.comments} events={result.data.events} />
            ) : result.problem.status === 404 ? (
              <PermissionDenied
                reason="This post isn't available. It may have been removed."
                backHref={back}
                backLabel="Back to the wall"
              />
            ) : result.problem.status === 403 ? (
              <PermissionDenied reason="The social wall is for camp residents." backHref={`/c/${ctx.slug}/home`} backLabel="Go to Home" />
            ) : (
              <RetryError description="We couldn't load this post. Try again." requestId={result.problem.requestId} />
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
