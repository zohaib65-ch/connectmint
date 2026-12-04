import { Suspense } from "react";
import { MessageSquareIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { getWallFeed } from "../api";
import type { WallCtx } from "../context";
import { RetryError } from "./RetryError";
import { PostSkeleton } from "./Skeletons";
import { WallPreviewList } from "./WallPreviewList";

/**
 * HOME-01 section 9: the three latest wall posts (official variant for announcements) and "Open the wall".
 * Render it only for RES, ADM and COO. It loads inside its own Suspense boundary with loading, empty and error states.
 * Home posts text only from here (decision HOME-14); polls, files and events use WAL-01.
 */
export function WallPreview({ ctx }: { ctx: WallCtx }) {
  return (
    <section aria-labelledby="wall-preview-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="wall-preview-heading" className="font-heading text-lg font-semibold">
          Social wall
        </h2>
        <ButtonLink href={`/c/${ctx.slug}/wall`} variant="ghost" className="h-11">
          Open the wall
        </ButtonLink>
      </div>
      <Suspense
        fallback={
          <div role="status" aria-label="Loading the wall" className="flex flex-col gap-3">
            <PostSkeleton />
            <PostSkeleton />
          </div>
        }
      >
        <WallPreviewBody ctx={ctx} />
      </Suspense>
    </section>
  );
}

async function WallPreviewBody({ ctx }: { ctx: WallCtx }) {
  const result = await getWallFeed(ctx.campId, { limit: 3 });
  if (!result.ok) {
    if (result.problem.status === 403 || result.problem.status === 404) return null;
    return <RetryError description="We couldn't load the wall. Try again." requestId={result.problem.requestId} />;
  }
  const latest = [...result.data.feed.pinned, ...result.data.feed.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3);
  return (
    <WallPreviewList ctx={ctx} posts={latest} events={result.data.events}>
      {latest.length === 0 ? (
        <EmptyState
          icon={MessageSquareIcon}
          title="The wall is quiet"
          description="No one has posted yet. Share news with your neighbours."
        />
      ) : null}
    </WallPreviewList>
  );
}
