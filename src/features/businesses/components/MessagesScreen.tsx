"use client";

// Business team communication (M4 Batch 2): channels (managers post, everyone reads), groups, a thread per location
// and direct messages, with files, voice notes, replies, reactions and polls. Reuses the shared ChatThread, Composer
// and PollCard. Everything lives in the business's own store, so nothing here appears in a camp or household, and
// uploads use the business's scope ("biz:<businessId>"). Phone: the list, then the open conversation with a back link.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftIcon, HashIcon, MapPinIcon, MegaphoneIcon, MessageSquareIcon, MessageSquarePlusIcon, UserIcon, UsersIcon, VoteIcon, XIcon, type LucideIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ChatThread } from "@/components/shared/feeds/ChatThread";
import { Composer } from "@/components/shared/feeds/Composer";
import { PollCard } from "@/components/shared/feeds/PollCard";
import type { ChatMessage } from "@/components/shared/feeds/types";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { SelectInput, TextArea, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { uploadChatFiles } from "@/features/messaging/upload";
import { cn } from "@/lib/utils";
import type { Business, BusinessMember, BusinessMessage, BusinessThread, BusinessThreadDetail, BusinessThreadKind } from "@/lib/api/domains/businesses/types";
import { createPollAction, createThreadAction, deleteMessageAction, editMessageAction, reactMessageAction, sendMessageAction, votePollAction } from "../actions";
import { can, threadKindLabel } from "../labels";

const KIND: { kind: BusinessThreadKind; label: string; icon: LucideIcon }[] = [
  { kind: "channel", label: "Channels", icon: MegaphoneIcon },
  { kind: "group", label: "Groups", icon: UsersIcon },
  { kind: "location", label: "Locations", icon: MapPinIcon },
  { kind: "direct", label: "Direct messages", icon: UserIcon },
];
const sizeLabel = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`);

function toChat(m: BusinessMessage): ChatMessage {
  return {
    id: m.id,
    author: m.from,
    body: m.body,
    sentAt: m.at,
    editedAt: m.editedAt,
    deleted: m.deleted,
    replyTo: m.replyTo,
    reactions: m.reactions,
    attachments: m.attachments.map((a) => ({ id: a.id, name: a.name, url: a.url, kind: a.kind, sizeLabel: sizeLabel(a.size), durationSeconds: a.durationSeconds, alt: a.kind === "image" ? a.name : undefined })),
  };
}

export function MessagesScreen({ business: b, base, threads, detail, members }: { business: Business; base: string; threads: BusinessThread[]; detail: BusinessThreadDetail | null; members: BusinessMember[] }) {
  const [creating, setCreating] = useState(false);
  const active = detail?.thread ?? null;
  return (
    <div className="grid min-h-[60dvh] gap-4 md:grid-cols-[18rem_1fr]">
      <nav aria-label="Conversations" className={cn("rounded-card border bg-card", active && "hidden md:block")}>
        <div className="flex items-center justify-between gap-2 border-b px-4 py-2">
          <span className="font-medium">Conversations</span>
          <Button size="sm" variant="outline" onClick={() => setCreating(true)} disabled={!members.length}>
            <MessageSquarePlusIcon aria-hidden />
            New
          </Button>
        </div>
        {threads.length ? (
          KIND.map((g) => {
            const list = threads.filter((t) => t.kind === g.kind);
            if (!list.length) return null;
            return (
              <section key={g.kind} aria-labelledby={`th-${g.kind}`}>
                <h2 id={`th-${g.kind}`} className="px-4 pt-3 pb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {g.label}
                </h2>
                <ul>
                  {list.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={`${base}/messages?thread=${t.id}`}
                        aria-current={active?.id === t.id ? "page" : undefined}
                        className={cn("flex min-h-14 items-start gap-3 px-4 py-2.5 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-ring", active?.id === t.id && "bg-accent")}
                      >
                        <g.icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate font-medium">{t.title}</span>
                            {t.unread ? <Badge aria-label={`${t.unread} unread`}>{t.unread}</Badge> : null}
                          </span>
                          <span className="line-clamp-1 text-sm text-muted-foreground">{t.lastBody || "No messages yet"}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        ) : (
          <div className="p-4">
            <EmptyState icon={MessageSquareIcon} title="No conversations yet" description="Start a direct message, or ask a manager to set up a group." />
          </div>
        )}
      </nav>
      <section aria-label={active ? active.title : "Conversation"} className={cn("flex h-[calc(100svh-14rem)] min-h-[480px] flex-col overflow-hidden rounded-card border bg-card", !active && "hidden md:flex")}>
        {detail ? (
          <Conversation key={detail.thread.id} business={b} base={base} detail={detail} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState icon={MessageSquareIcon} title="Pick a conversation" description="Choose one on the left to read and reply." />
          </div>
        )}
      </section>
      {creating ? <NewConversation business={b} base={base} members={members} onClose={() => setCreating(false)} /> : null}
    </div>
  );
}

function Conversation({ business: b, base, detail }: { business: Business; base: string; detail: BusinessThreadDetail }) {
  const { run } = useAdminWrite();
  const t = detail.thread;
  const [key, setKey] = useState(newKey);
  const [reply, setReply] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [polling, setPolling] = useState(false);
  const [people, setPeople] = useState(false);
  const byId = new Map(detail.messages.map((m) => [m.id, m]));
  const Icon = KIND.find((k) => k.kind === t.kind)?.icon ?? HashIcon;

  async function onSend(text: string, files: File[]) {
    if (editing) {
      const r = await run(() => editMessageAction(b.id, editing.id, text));
      if (!r) throw new Error("handled");
      setEditing(null);
      return;
    }
    let attachments: Awaited<ReturnType<typeof uploadChatFiles>> = [];
    if (files.length) {
      attachments = await uploadChatFiles(`biz:${b.id}`, files);
      if (attachments === null) throw new Error("handled");
    }
    const r = await run(() => sendMessageAction(b.id, t.id, { body: text, replyToId: reply?.id, attachments: attachments ?? [] }, key));
    if (!r) throw new Error("handled");
    setKey(newKey());
    setReply(null);
  }

  return (
    <>
      <header className="flex items-center gap-2 border-b px-3 py-2">
        <Link href={`${base}/messages`} className="-ml-1 inline-flex size-11 items-center justify-center rounded-md hover:bg-muted md:hidden" aria-label="Back to conversations">
          <ArrowLeftIcon aria-hidden className="size-5" />
        </Link>
        <Icon aria-hidden className="size-4 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-heading text-base font-semibold">{t.title}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {threadKindLabel[t.kind]} · {t.memberCount} {t.memberCount === 1 ? "person" : "people"}
            {t.description ? ` · ${t.description}` : ""}
          </p>
        </div>
        <Button variant="ghost" size="icon" className="size-11" aria-label="People in this conversation" onClick={() => setPeople(true)}>
          <UsersIcon aria-hidden />
        </Button>
      </header>
      <OfflineBanner message="You're offline. Connect to send messages." />
      <ChatThread
        className="flex-1"
        messages={detail.messages.map(toChat)}
        currentUserId={b.viewer.memberId}
        timeZone={b.timeZone}
        lastReadId={detail.lastReadId}
        empty={<p className="m-auto max-w-sm py-12 text-center text-muted-foreground">{t.canPost ? "No messages yet. Say hello." : "Nothing posted yet."}</p>}
        onReact={(id, emoji) => void run(() => reactMessageAction(b.id, id, emoji))}
        onReply={(m) => (setEditing(null), setReply(m))}
        onEdit={(m) => (byId.get(m.id)?.poll ? toast.add({ title: "Polls can't be edited", type: "error" }) : (setReply(null), setEditing(m)))}
        onDelete={(m) => setDeleting(m)}
        onRetry={() => undefined}
        renderEmbed={(m) => {
          const poll = byId.get(m.id)?.poll;
          if (!poll) return null;
          return (
            <PollCard
              poll={{ ...poll, anonymous: false, allowChange: true }}
              timeZone={b.timeZone}
              onVote={async (ids) => {
                const r = await run(() => votePollAction(b.id, poll.id, ids), { success: "Vote saved" });
                if (!r) throw new Error("handled");
              }}
            />
          );
        }}
      />
      {t.canPost ? (
        <Composer
          key={editing ? `edit-${editing.id}` : "new"}
          label={`Message ${t.title}`}
          placeholder={t.kind === "channel" ? "Post to the channel" : "Write a message"}
          onSend={onSend}
          initialText={editing?.body ?? ""}
          submitLabel={editing ? "Save" : "Send"}
          maxLength={4000}
          allowAttachments={!editing}
          allowVoice={!editing}
          voiceMaxSeconds={300}
          tools={
            <Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Create a poll" disabled={Boolean(editing)} onClick={() => setPolling(true)}>
              <VoteIcon aria-hidden />
            </Button>
          }
          context={
            reply || editing ? (
              <div className="flex items-center gap-2 rounded-control bg-muted px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{editing ? "Editing message" : `Replying to ${reply!.author.name}: ${reply!.body || "Attachment"}`}</span>
                <Button variant="ghost" size="icon" className="size-9" aria-label={editing ? "Cancel editing" : "Cancel reply"} onClick={() => (editing ? setEditing(null) : setReply(null))}>
                  <XIcon aria-hidden />
                </Button>
              </div>
            ) : null
          }
        />
      ) : (
        <p className="border-t px-4 py-3 text-sm text-muted-foreground">Only managers post in this channel. You can read it, vote in polls and react.</p>
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this message?"
        description="It's removed for everyone in the conversation."
        confirmLabel="Delete message"
        tone="destructive"
        onConfirm={async () => {
          const r = await run(() => deleteMessageAction(b.id, deleting!.id), { success: "Message deleted" });
          if (r !== null) setDeleting(null);
          return r !== null;
        }}
      />
      {polling ? <PollDialog business={b} threadId={t.id} onClose={() => setPolling(false)} /> : null}
      {people ? (
        <ResponsiveDialog open onOpenChange={setPeople} title={t.title} description={`${detail.members.length} ${detail.members.length === 1 ? "person" : "people"}`}>
          <ul className="divide-y">
            {detail.members.map((m) => (
              <li key={m.id} className="py-2">
                {m.name}
                {m.id === b.viewer.memberId ? <span className="text-muted-foreground"> (you)</span> : null}
              </li>
            ))}
          </ul>
        </ResponsiveDialog>
      ) : null}
    </>
  );
}

function PollDialog({ business: b, threadId, onClose }: { business: Business; threadId: string; onClose: () => void }) {
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(false);
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Create a poll"
      description="Everyone in the conversation can vote and see the results."
      footer={
        <SubmitButton pending={pending} onClick={async () => (await run(() => createPollAction(b.id, threadId, { question, options, multiple }, key), { success: "Poll posted" })) && onClose()}>
          Post poll
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        <TextInput id="poll-q" label="Question" value={question} onChange={setQuestion} error={errors.question} maxLength={140} />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Options</legend>
          {options.map((o, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <TextInput id={`poll-o${i}`} label={`Option ${i + 1}`} value={o} onChange={(v) => setOptions(options.map((x, j) => (j === i ? v : x)))} maxLength={80} />
              </div>
              {options.length > 2 ? (
                <Button variant="ghost" size="icon" className="size-11" aria-label={`Remove option ${i + 1}`} onClick={() => setOptions(options.filter((_, j) => j !== i))}>
                  <XIcon aria-hidden />
                </Button>
              ) : null}
            </div>
          ))}
          {errors.options ? <p className="text-sm text-destructive">{errors.options}</p> : null}
          {options.length < 10 ? (
            <Button variant="outline" size="sm" onClick={() => setOptions([...options, ""])}>
              Add option
            </Button>
          ) : null}
        </fieldset>
        <div className="flex items-center gap-3">
          <Switch id="poll-multi" checked={multiple} onCheckedChange={(v) => setMultiple(Boolean(v))} />
          <Label htmlFor="poll-multi">Let people pick more than one</Label>
        </div>
      </div>
    </ResponsiveDialog>
  );
}

function NewConversation({ business: b, base, members, onClose }: { business: Business; base: string; members: BusinessMember[]; onClose: () => void }) {
  const router = useRouter();
  const { run, pending, errors } = useAdminWrite();
  const [key] = useState(newKey);
  const manager = can(b, "team.manage") || can(b, "workspace.manage");
  const [kind, setKind] = useState<"direct" | "group" | "channel">("direct");
  const [to, setTo] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const people = members.filter((m) => m.id !== b.viewer.memberId && m.role !== "customer" && (m.status === "active" || m.status === "on_leave"));
  const create = async () => {
    const r = await run(() => createThreadAction(b.id, { kind, title: kind === "direct" ? undefined : title, description: description || undefined, memberIds: kind === "direct" ? (to ? [to] : []) : kind === "group" ? picked : [] }, key), { refresh: false });
    if (r) {
      onClose();
      router.push(`${base}/messages?thread=${r.id}`);
      router.refresh();
    }
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="New conversation"
      description="Only people in this business can be added. Business conversations stay separate from your community and household messages."
      footer={
        <SubmitButton pending={pending} onClick={create}>
          {kind === "direct" ? "Start conversation" : kind === "group" ? "Create group" : "Create channel"}
        </SubmitButton>
      }
    >
      <div className="space-y-4">
        {manager ? (
          <SelectInput
            id="nc-kind"
            label="Kind"
            value={kind}
            onChange={(v) => setKind(v as typeof kind)}
            options={[
              { value: "direct", label: "Direct message (two people)" },
              { value: "group", label: "Group (people you choose)" },
              { value: "channel", label: "Channel (everyone reads, managers post)" },
            ]}
          />
        ) : null}
        {kind === "direct" ? (
          <SelectInput id="nc-to" label="Who" value={to} onChange={setTo} options={people.map((m) => ({ value: m.id, label: `${m.name}, ${m.jobTitle}` }))} error={errors.memberIds} />
        ) : (
          <>
            <TextInput id="nc-title" label="Name" value={title} onChange={setTitle} error={errors.title} maxLength={60} />
            <TextArea id="nc-desc" label="What it's for (optional)" value={description} onChange={setDescription} rows={2} maxLength={200} error={errors.description} />
          </>
        )}
        {kind === "group" ? (
          <fieldset>
            <legend className="mb-2 text-sm font-medium">People</legend>
            <ul className="max-h-64 space-y-1 overflow-y-auto">
              {people.map((m) => (
                <li key={m.id} className="flex min-h-11 items-center gap-3">
                  <Checkbox id={`nc-${m.id}`} checked={picked.includes(m.id)} onCheckedChange={(v) => setPicked(v ? [...picked, m.id] : picked.filter((x) => x !== m.id))} />
                  <Label htmlFor={`nc-${m.id}`} className="font-normal">
                    {m.name} <span className="text-muted-foreground">· {m.jobTitle}</span>
                  </Label>
                </li>
              ))}
            </ul>
            {errors.memberIds ? <p className="mt-1 text-sm text-destructive">{errors.memberIds}</p> : null}
          </fieldset>
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
