"use client";

import { useState, type ReactNode } from "react";
import { Composer } from "@/components/shared/feeds/Composer";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { SharedEvent, WallPost } from "@/lib/api/domains/wall/types";
import { createPostAction } from "../actions";
import { newKey, retryAfter } from "../adapters";
import type { WallCtx } from "../context";
import { WallPostCard } from "./WallPostCard";

/** Client half of WallPreview: the text composer and the latest posts. */
export function WallPreviewList({
  ctx,
  posts: initial,
  events,
  children,
}: {
  ctx: WallCtx;
  posts: WallPost[];
  events: Record<string, SharedEvent>;
  children?: ReactNode;
}) {
  const online = useOnline();
  const [posts, setPosts] = useState(initial);
  return (
    <div className="flex flex-col gap-3">
      {ctx.verified ? (
        <div className="overflow-hidden rounded-card border bg-card shadow-card">
          <Composer
            label="Share something with your neighbours"
            placeholder="Share something with your neighbours"
            disabledReason={online ? undefined : "You're offline. Open the wall to queue a post."}
            onSend={async (text) => {
              const r = await createPostAction({ campId: ctx.campId, idempotencyKey: newKey(), kind: "post", body: text });
              if (!r.ok) {
                const n = retryAfter(r.problem);
                toast.add({
                  title: "Post not shared",
                  description: n ? `You're posting quickly. Try again in ${n} seconds.` : (r.problem.detail ?? "Try again."),
                  type: "error",
                });
                return;
              }
              toast.add({ title: "Post shared", type: "success" });
              setPosts((all) => [r.data.post, ...all].slice(0, 3));
            }}
          />
        </div>
      ) : null}
      {children}
      {posts.map((p) => (
        <WallPostCard
          key={p.id}
          ctx={ctx}
          post={p}
          event={p.eventId ? events[p.eventId] : undefined}
          onChange={(n) => setPosts((all) => all.map((x) => (x.id === n.id ? n : x)))}
          onRemoved={(id) => setPosts((all) => all.filter((x) => x.id !== id))}
          onBlocked={(pid) => setPosts((all) => all.filter((x) => x.author.id !== pid))}
        />
      ))}
    </div>
  );
}
