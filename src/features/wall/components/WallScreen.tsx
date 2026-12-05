"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { MessageSquareIcon, SearchXIcon } from "lucide-react";
import { FeedNewItemsPill } from "@/components/shared/feeds/FeedNewItemsPill";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PendingSyncBadge } from "@/components/shared/states/PendingSyncBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { SharedEvent, WallFeed, WallPost } from "@/lib/api/domains/wall/types";
import { enqueue, listOutbox, onOutboxChange, removeItem, replay, updateItem, type OutboxItem } from "@/lib/offline/outbox";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { createPostAction, loadPostAction } from "../actions";
import { newKey } from "../adapters";
import { wallHref, type WallCtx } from "../context";
import { WallComposer, type ComposerSubmit } from "./WallComposer";
import { WallPostCard } from "./WallPostCard";

type Props = {
  ctx: WallCtx;
  feed: WallFeed;
  events: Record<string, SharedEvent>;
  query: { q?: string; kind?: string; cursor?: string };
  initialEvent?: SharedEvent | null;
  eventProblem?: boolean;
  olderHref: string | null;
};

const toasts: Record<string, string> = {
  post: "Posted",
  question: "Question posted",
  poll: "Poll posted",
  announcement: "Announcement posted",
};

type Pending = { key: string; input: ComposerSubmit; state: "syncing" | "queued" | "failed"; error?: string; outboxId?: string };

export function WallScreen({ ctx, feed, events: initialEvents, query, initialEvent, eventProblem, olderHref }: Props) {
  const router = useRouter();
  const online = useOnline();
  const live = !query.q && !query.kind && !query.cursor;
  const [source, setSource] = useState(feed);
  const [items, setItems] = useState(feed.items);
  const [pinned, setPinned] = useState(feed.pinned);
  const [events, setEvents] = useState(initialEvents);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [buffer, setBuffer] = useState<WallPost[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  // A server refresh brings a new feed: take it (render-time sync, no effect).
  if (source !== feed) {
    setSource(feed);
    setItems(feed.items);
    setPinned(feed.pinned);
    setEvents(initialEvents);
  }

  const replace = (post: WallPost) => {
    setItems((all) => all.map((p) => (p.id === post.id ? post : p)));
    setPinned((all) => all.map((p) => (p.id === post.id ? post : p)));
  };
  const drop = (postId: string) => setRemoved((s) => new Set(s).add(postId));
  const blocked = (personId: string) => {
    setItems((all) => all.filter((p) => p.author.id !== personId));
    setPinned((all) => all.filter((p) => p.author.id !== personId));
  };

  // ---- Offline outbox (text posts and questions only) ----
  const syncOutbox = useCallback(async () => {
    const list = (await listOutbox().catch(() => [] as OutboxItem[])).filter((i) => i.kind === "post" && i.campId === ctx.campId);
    setPending((cur) => [
      ...cur.filter((p) => !p.outboxId),
      ...list.map((i) => ({ key: i.idempotencyKey, input: i.payload as ComposerSubmit, state: i.state, error: i.error, outboxId: i.id })),
    ]);
  }, [ctx.campId]);

  const flush = useCallback(async () => {
    await replay(async (item) => {
      if (item.kind !== "post" || item.campId !== ctx.campId) return { ok: false, error: "Skipped", retryable: true };
      const r = await createPostAction({ campId: ctx.campId, idempotencyKey: item.idempotencyKey, ...(item.payload as ComposerSubmit) });
      if (r.ok) return { ok: true };
      return {
        ok: false,
        error: r.problem.errors?.[0]?.message ?? r.problem.detail ?? "Your post wasn't sent.",
        retryable: r.problem.status >= 500 || r.problem.status === 429,
      };
    }).catch(() => undefined);
    router.refresh();
  }, [ctx.campId, router]);

  useEffect(() => {
    const t = setTimeout(() => void syncOutbox(), 0);
    const off = onOutboxChange(() => void syncOutbox());
    return () => {
      clearTimeout(t);
      off();
    };
  }, [syncOutbox]);

  useEffect(() => {
    if (online) void flush();
  }, [online, flush]);

  // ---- Real time (topic "wall") ----
  useRealtime("wall", async (event) => {
    const data = (event.data ?? {}) as { postId?: string; authorId?: string };
    if (!data.postId) return;
    if (event.type === "post.deleted") return drop(data.postId);
    if (event.type === "post.created") {
      if (!live || data.authorId === ctx.me.id) return;
      const r = await loadPostAction({ campId: ctx.campId, postId: data.postId });
      if (r.ok) {
        setEvents((e) => ({ ...e, ...r.data.events }));
        setBuffer((b) => (b.some((p) => p.id === r.data.post.id) ? b : [r.data.post, ...b]));
      }
      return;
    }
    if (event.type === "post.pinned" || event.type === "post.unpinned") return router.refresh();
    const shown = [...items, ...pinned].find((p) => p.id === data.postId);
    if (!shown) return;
    const r = await loadPostAction({ campId: ctx.campId, postId: data.postId });
    if (r.ok && r.data.post.version >= shown.version) replace(r.data.post);
  });

  const reveal = () => {
    setItems((all) => [...buffer.filter((b) => !all.some((p) => p.id === b.id)), ...all]);
    setBuffer([]);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const send = async (input: ComposerSubmit, key = newKey()) => {
    const optimistic = (input.kind === "post" || input.kind === "question") && input.attachmentUploadIds.length === 0 && !input.eventId;
    if (optimistic) setPending((p) => [{ key, input, state: "syncing" }, ...p]);
    const r = await createPostAction({ campId: ctx.campId, idempotencyKey: key, ...input });
    if (optimistic) setPending((p) => p.filter((x) => x.key !== key));
    if (!r.ok) return r.problem;
    toast.add({ title: toasts[input.kind] ?? "Posted", type: "success" });
    setEvents((e) => ({ ...e, ...r.data.events }));
    setItems((all) => [r.data.post, ...all.filter((p) => p.id !== r.data.post.id)]);
    return null;
  };

  const queue = async (input: ComposerSubmit) => {
    await enqueue("post", ctx.campId, input);
    toast.add({ title: "Saved. It will post when you're back online.", type: "success" });
  };

  const visible = items.filter((p) => !pinned.some((x) => x.id === p.id) || !live);
  const nothing = visible.length === 0 && pinned.length === 0 && pending.length === 0;

  const card = (post: WallPost) =>
    removed.has(post.id) ? (
      <p key={post.id} className="rounded-card border border-dashed border-border p-4 text-sm text-muted-foreground">
        This post was removed
      </p>
    ) : (
      <WallPostCard
        key={post.id}
        ctx={ctx}
        post={post}
        event={post.eventId ? events[post.eventId] : undefined}
        onChange={replace}
        onRemoved={drop}
        onBlocked={blocked}
      />
    );

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] 2xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-4">
        {ctx.verified ? (
          <WallComposer
            ctx={ctx}
            initialEvent={initialEvent}
            eventProblem={eventProblem}
            onSubmit={(i) => send(i)}
            onQueue={queue}
            textRef={textRef}
          />
        ) : (
          <Alert>
            <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
              <span>Verify your household to post on the wall.</span>
              <ButtonLink href={`/c/${ctx.slug}/welcome/household`} variant="outline" className="h-11">
                Verify household
              </ButtonLink>
            </AlertDescription>
          </Alert>
        )}

        <FeedNewItemsPill count={buffer.length} label="posts" onReveal={reveal} className="sticky top-16 z-10" />

        {pending.length > 0 ? (
          <ul aria-label="Posts waiting to send" className="flex flex-col gap-3">
            {pending.map((p) => (
              <li key={p.key} className="flex flex-col gap-2 rounded-card border border-border bg-card p-4 shadow-card">
                <PendingSyncBadge
                  state={p.state}
                  onRetry={
                    p.state === "failed" && p.outboxId
                      ? async () => {
                          const all = await listOutbox();
                          const item = all.find((i) => i.id === p.outboxId);
                          if (item) await updateItem({ ...item, state: "queued", error: undefined });
                          if (online) void flush();
                        }
                      : undefined
                  }
                />
                <p className="whitespace-pre-wrap text-sm">{p.input.body}</p>
                {p.state === "failed" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {p.error ? <p className="text-[13px] text-destructive">{p.error}</p> : null}
                    <Button
                      variant="outline"
                      className="h-11"
                      onClick={async () => {
                        if (p.outboxId) await removeItem(p.outboxId);
                        if (textRef.current) textRef.current.focus();
                        toast.add({ title: "Removed from the queue", description: "Write it again in the composer.", type: "success" });
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}

        {live && pinned.length > 0 ? (
          <section aria-label="Pinned posts" className="flex flex-col gap-3 lg:hidden">
            {pinned.map(card)}
          </section>
        ) : null}

        {nothing ? (
          query.q || query.kind ? (
            <EmptyState
              icon={SearchXIcon}
              title={query.q ? `No posts match '${query.q}'` : "No posts match these filters"}
              description="Try other words or clear the filters."
              action={
                <ButtonLink href={wallHref(ctx)} variant="outline" className="h-11">
                  Clear search
                </ButtonLink>
              }
            />
          ) : (
            <EmptyState
              icon={MessageSquareIcon}
              title="The wall is quiet"
              description="No one has posted yet. Share news, ask a question or start a poll."
              action={
                ctx.verified ? (
                  <Button className="h-11" onClick={() => textRef.current?.focus()}>
                    Write the first post
                  </Button>
                ) : undefined
              }
            />
          )
        ) : (
          <section aria-label="Posts" className="flex flex-col gap-3">
            {visible.map(card)}
          </section>
        )}

        {olderHref ? (
          online ? (
            <ButtonLink href={olderHref} variant="outline" className="h-11 self-center">
              Load older posts
            </ButtonLink>
          ) : (
            <p className="self-center text-[13px] text-muted-foreground">You&apos;re offline. Connect to load older posts.</p>
          )
        ) : null}
      </div>

      <aside className="hidden flex-col gap-4 lg:flex" aria-label="Wall extras">
        <section className="rounded-card border border-border bg-card p-4 text-sm shadow-card">
          <h2 className="mb-2 font-heading text-base font-semibold">Search tips</h2>
          <p className="text-muted-foreground">
            Search finds words in posts and comments. Use Filters to see only questions, polls or your own posts.
          </p>
        </section>
        {live && pinned.length > 0 ? (
          <section aria-label="Pinned posts" className="flex flex-col gap-3">
            {pinned.map(card)}
          </section>
        ) : null}
        <Link href={`/c/${ctx.slug}/events`} className="text-sm font-medium text-primary underline-offset-2 hover:underline">
          See what&apos;s on in Events
        </Link>
      </aside>
    </div>
  );
}
