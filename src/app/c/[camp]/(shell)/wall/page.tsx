import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { getShareableEvent, getWallFeed } from "@/features/wall/api";
import { RetryError } from "@/features/wall/components/RetryError";
import { WallScreen } from "@/features/wall/components/WallScreen";
import { WallToolbar } from "@/features/wall/components/WallToolbar";
import { wallCtx } from "@/features/wall/ctx.server";
import type { WallPostKind } from "@/lib/api/domains/wall/types";

export const metadata: Metadata = { title: "Social wall" };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const kinds = ["post", "question", "poll", "announcement", "mine"];

/** WAL-01: the camp feed, composer and search. */
export default function WallPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  return (
    <SectionGate params={params} section="wall">
      {async (resolved) => {
        const sp = await searchParams;
        const q = one(sp.q).trim().slice(0, 100) || undefined;
        const kindRaw = one(sp.kind);
        const kind = kinds.includes(kindRaw) ? (kindRaw as WallPostKind | "mine") : undefined;
        const cursor = /^\d+$/.test(one(sp.cursor)) ? one(sp.cursor) : undefined;
        const shareEvent = one(sp.shareEvent).slice(0, 64) || undefined;
        const ctx = await wallCtx(resolved);
        const [result, shared] = await Promise.all([
          getWallFeed(ctx.campId, { q, kind, cursor, limit: 20 }),
          shareEvent ? getShareableEvent(ctx.campId, shareEvent) : Promise.resolve(null),
        ]);
        const base = `/c/${ctx.slug}/wall`;
        const older = (next: string) => {
          const p = new URLSearchParams();
          if (q) p.set("q", q);
          if (kind) p.set("kind", kind);
          p.set("cursor", next);
          return `${base}?${p}`;
        };
        return (
          <>
            <OfflineBanner />
            <PageHeader title="Social wall" description="Posts and questions from your neighbours." actions={<WallToolbar ctx={ctx} />} />
            {!result.ok && result.problem.status >= 500 ? (
              <RetryError
                description="We couldn't load the wall. Check your connection and try again."
                requestId={result.problem.requestId}
              />
            ) : (
              <PageState result={result}>
                {({ feed, events }) => (
                  <WallScreen
                    ctx={ctx}
                    feed={feed}
                    events={events}
                    query={{ q, kind, cursor }}
                    initialEvent={shared?.ok ? shared.data : null}
                    eventProblem={Boolean(shared && !shared.ok)}
                    olderHref={feed.nextCursor ? older(feed.nextCursor) : null}
                  />
                )}
              </PageState>
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
