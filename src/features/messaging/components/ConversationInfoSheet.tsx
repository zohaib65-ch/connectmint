"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useEffect, useState } from "react";
import { FileIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/use-online";
import type { Conversation, ConversationFile, Recipient } from "@/lib/api/domains/messaging/types";
import { addMembersAction, filesAction, leaveAction, removeMemberAction, renameAction } from "../actions";
import { formatBytes, levelLabels } from "../labels";
import { renameSchema } from "../schemas";
import { RecipientPicker } from "./RecipientPicker";

/** MSG-02 info: members, notification level, shared files and the conversation's actions. */
export function ConversationInfoSheet({
  open,
  onOpenChange,
  campId,
  me,
  conversation: conv,
  timeZone,
  onChanged,
  onReport,
  onBlock,
  onLeft,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  campId: string;
  base: string;
  me: { id: string; name: string };
  conversation: Conversation;
  timeZone: string;
  onChanged: () => void;
  onReport: () => void;
  onBlock: (person: { id: string; name: string }) => void;
  onLeft: () => void;
}) {
  const mobile = useIsMobile();
  const online = useOnline();
  const [files, setFiles] = useState<ConversationFile[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const owner = conv.myRole === "owner" && conv.kind === "group";
  const other = conv.kind === "direct" ? conv.members.find((m) => m.id !== me.id) : undefined;

  useEffect(() => {
    if (!open || !online) return;
    let live = true;
    void filesAction({ campId, conversationId: conv.id }).then((r) => live && setFiles(r.ok ? r.data.items : []));
    return () => {
      live = false;
    };
  }, [open, online, campId, conv.id]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={mobile ? "bottom" : "right"} className="max-h-[90svh] w-full overflow-y-auto sm:max-w-[360px]">
        <SheetHeader>
          <SheetTitle>{conv.title}</SheetTitle>
          <SheetDescription>{conv.caption ?? "Conversation details"}</SheetDescription>
        </SheetHeader>
        <div className="space-y-5 px-4 pb-6">
          <p className="text-sm">
            <span className="text-muted-foreground">Notifications: </span>
            {levelLabels[conv.level]}
            {conv.mutedUntil ? (
              <>
                {" "}
                until <DateText value={conv.mutedUntil} format="datetime" timeZone={timeZone} />
              </>
            ) : null}
          </p>

          {conv.members.length ? (
            <section aria-labelledby="members-title" className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 id="members-title" className="text-base">
                  People ({conv.members.length})
                </h2>
                {owner ? (
                  <Button variant="outline" size="sm" className="h-9" disabled={!online} onClick={() => setAdding(true)}>
                    Add people
                  </Button>
                ) : null}
              </div>
              <ul className="divide-y rounded-card border">
                {conv.members.map((m) => (
                  <li key={m.id}>
                    <Item className="rounded-none">
                      <ItemMedia>
                        <Avatar className="size-8">
                          <AvatarFallback className="bg-muted">
                            <PersonPlaceholder />
                          </AvatarFallback>
                        </Avatar>
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle>
                          {m.id === me.id ? `${m.name} (you)` : m.name}
                          {m.role === "owner" ? <Badge variant="secondary">Owner</Badge> : null}
                        </ItemTitle>
                        {m.houseNumber ? (
                          <ItemDescription>
                            <HouseChip number={m.houseNumber} />
                          </ItemDescription>
                        ) : null}
                      </ItemContent>
                      {owner && m.id !== me.id ? (
                        <ItemActions>
                          <Button variant="ghost" size="sm" className="h-9" disabled={!online} onClick={() => setRemoving(m)}>
                            Remove
                          </Button>
                        </ItemActions>
                      ) : null}
                    </Item>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="files-title" className="space-y-2">
            <h2 id="files-title" className="text-base">
              Shared files
            </h2>
            {!online ? (
              <p className="text-sm text-muted-foreground">Connect to see shared files.</p>
            ) : files === null ? (
              <div className="space-y-2" role="status" aria-label="Loading files">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : files.length === 0 ? (
              <p className="text-sm text-muted-foreground">Files and photos shared here show in this list.</p>
            ) : (
              <ul className="divide-y rounded-card border">
                {files.slice(0, 20).map((f) => (
                  <li key={`${f.messageId}-${f.attachment.id}`}>
                    <Item render={<a href={f.attachment.url} target="_blank" rel="noopener noreferrer" />} className="rounded-none">
                      <ItemMedia>
                        <FileIcon aria-hidden className="size-4" />
                      </ItemMedia>
                      <ItemContent className="min-w-0">
                        <ItemTitle className="truncate">{f.attachment.name}</ItemTitle>
                        <ItemDescription>
                          {formatBytes(f.attachment.size)} · {f.author.name} ·{" "}
                          <DateText value={f.sentAt} format="relative" timeZone={timeZone} />
                        </ItemDescription>
                      </ItemContent>
                    </Item>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Separator />
          <div className="flex flex-col gap-2">
            {owner ? (
              <Button variant="outline" className="h-11 justify-start" disabled={!online} onClick={() => setRenaming(true)}>
                Rename conversation
              </Button>
            ) : null}
            {other ? (
              <Button variant="outline" className="h-11 justify-start" disabled={!online} onClick={() => onBlock(other)}>
                Block {other.name}
              </Button>
            ) : null}
            <Button variant="outline" className="h-11 justify-start" disabled={!online} onClick={onReport}>
              Report conversation
            </Button>
            {conv.kind === "group" || (conv.kind === "channel" && !conv.required) ? (
              <Button variant="outline" className="h-11 justify-start text-destructive" disabled={!online} onClick={() => setLeaving(true)}>
                {conv.kind === "channel" ? "Leave channel" : "Leave conversation"}
              </Button>
            ) : conv.kind === "channel" ? (
              <p className="text-[13px] text-muted-foreground">
                This channel is required, so you can&apos;t leave it. Mute it from the bell button instead.
              </p>
            ) : null}
          </div>
        </div>
      </SheetContent>

      <AddPeopleDialog
        open={adding}
        onOpenChange={setAdding}
        campId={campId}
        conversationId={conv.id}
        exclude={conv.members.map((m) => m.id)}
        onDone={onChanged}
      />
      <RenameDialog open={renaming} onOpenChange={setRenaming} campId={campId} conversation={conv} onDone={onChanged} />
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.name ?? ""}?`}
        description="They'll stop receiving messages from this conversation."
        confirmLabel="Remove"
        tone="destructive"
        onConfirm={async () => {
          const r = await removeMemberAction({ campId, conversationId: conv.id, userId: removing!.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't remove them.", type: "error" });
            return false;
          }
          toast.add({ title: `${removing!.name} removed`, type: "success" });
          setRemoving(null);
          onChanged();
        }}
      />
      <ConfirmDialog
        open={leaving}
        onOpenChange={setLeaving}
        title={conv.kind === "channel" ? `Leave ${conv.title}?` : "Leave this conversation?"}
        description={
          conv.kind === "channel"
            ? "You can join again from Channels."
            : "You won't get new messages, and you'll lose access to the history."
        }
        confirmLabel="Leave"
        tone="destructive"
        onConfirm={async () => {
          const r = await leaveAction({ campId, conversationId: conv.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't leave.", type: "error" });
            return false;
          }
          toast.add({ title: conv.kind === "channel" ? `You left ${conv.title}` : "You left the conversation", type: "success" });
          onLeft();
        }}
      />
    </Sheet>
  );
}

function AddPeopleDialog({
  open,
  onOpenChange,
  campId,
  conversationId,
  exclude,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  conversationId: string;
  exclude: string[];
  onDone: () => void;
}) {
  const [people, setPeople] = useState<Recipient[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setPeople([]);
          setError(null);
          setRejected([]);
        }
      }}
      title="Add people"
      description="New people see messages from now on, not earlier ones."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton
            className="h-11"
            pending={pending}
            onClick={async () => {
              if (!people.length) return setError("Choose at least one person.");
              setPending(true);
              const r = await addMembersAction({ campId, conversationId, userIds: people.map((p) => p.id) });
              setPending(false);
              if (!r.ok) {
                setError(
                  r.problem.status === 409 ? "Group conversations can have up to 50 people." : (r.problem.detail ?? "Couldn't add people."),
                );
                return;
              }
              if (r.data.added.length) {
                toast.add({ title: "People added", type: "success" });
                onDone();
              }
              if (r.data.rejected.length) setRejected(r.data.rejected.map((x) => x.name));
              else onOpenChange(false);
            }}
          >
            Add
          </SubmitButton>
        </>
      }
    >
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor="add-people">People</FieldLabel>
        <RecipientPicker campId={campId} id="add-people" value={people} onChange={setPeople} exclude={exclude} invalid={Boolean(error)} />
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
      {rejected.length ? (
        <Alert variant="destructive" className="mt-3">
          <AlertDescription>
            These people can&apos;t be added: {rejected.join(", ")}. They don&apos;t accept messages from you.
          </AlertDescription>
        </Alert>
      ) : null}
    </ResponsiveDialog>
  );
}

function RenameDialog({
  open,
  onOpenChange,
  campId,
  conversation,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  conversation: Conversation;
  onDone: () => void;
}) {
  const form = useForm<{ title: string }>({ resolver: zodResolver(renameSchema), defaultValues: { title: conversation.title } });
  const submit = form.handleSubmit(async (values) => {
    const r = await renameAction({ campId, conversationId: conversation.id, title: values.title, version: conversation.version });
    if (!r.ok) return form.setError("title", { message: r.problem.detail ?? "Couldn't rename the conversation." });
    toast.add({ title: "Conversation renamed", type: "success" });
    onOpenChange(false);
    onDone();
  });
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Rename conversation"
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton form="rename-conv" type="submit" className="h-11" pending={form.formState.isSubmitting}>
            Save
          </SubmitButton>
        </>
      }
    >
      <form id="rename-conv" noValidate onSubmit={submit}>
        <TextField name="title" control={form.control} label="Conversation title" />
      </form>
    </ResponsiveDialog>
  );
}
