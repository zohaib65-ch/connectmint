"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LockIcon } from "lucide-react";
import { ChatThread } from "@/components/shared/feeds/ChatThread";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { GroupDetail } from "@/lib/api/domains/groups/types";
import type { ThreadMessage } from "@/lib/api/domains/messaging/types";
import { toChatMessage } from "../../messaging/adapters";
import { cancelJoinRequestAction, joinGroupAction } from "../actions";
import { GROUP_LIMITS_NOTE } from "../labels";

const noop = () => {};

/** GRP-03 for non-members: public groups show a read-only preview; private groups show the request flow. */
export function GroupJoinView({ campId, me, timeZone, group, preview }: { campId: string; me: string; timeZone: string; group: GroupDetail; preview: ThreadMessage[] }) {
  const router = useRouter();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function join(message?: string) {
    setBusy(true);
    setError(null);
    const r = await joinGroupAction({ campId, groupId: group.id, message });
    setBusy(false);
    if (!r.ok) return setError(r.problem.detail ?? "Couldn't join the group. Try again.");
    toast.add({ title: r.data.state === "member" ? `You joined ${group.name}` : "Request sent. An admin will review it.", type: "success" });
    setAsking(false);
    router.refresh();
  }

  async function cancel() {
    setBusy(true);
    const r = await cancelJoinRequestAction({ campId, groupId: group.id });
    setBusy(false);
    if (!r.ok) return setError(r.problem.detail ?? "Couldn't cancel the request.");
    toast.add({ title: "Request cancelled", type: "success" });
    router.refresh();
  }

  const action =
    group.joinState === "banned" ? (
      <p className="text-sm text-muted-foreground">You can&apos;t join this group. Contact a group admin if you think this is a mistake.</p>
    ) : group.archived ? (
      <p className="text-sm text-muted-foreground">This group was archived and isn&apos;t taking new members.</p>
    ) : group.joinState === "requested" ? (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm">Your request is waiting for an admin.</p>
        <Button variant="outline" className="h-11" disabled={busy || !online} onClick={() => void cancel()}>
          {busy ? <Spinner aria-hidden /> : null}
          Cancel request
        </Button>
      </div>
    ) : group.visibility === "public" ? (
      <Button className="h-11 w-full sm:w-auto" disabled={busy || !online} onClick={() => void join()}>
        {busy ? <Spinner aria-hidden /> : null}
        Join group
      </Button>
    ) : (
      <Button className="h-11 w-full sm:w-auto" disabled={!online} onClick={() => (setNote(""), setAsking(true))}>
        Ask to join
      </Button>
    );

  return (
    <div className="space-y-4">
      <OfflineBanner message="You're offline. Connect to join this group." />
      <section className="space-y-3 rounded-card border bg-card p-4 shadow-card">
        <p className="text-sm">{group.description || "No description yet."}</p>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {action}
        <p className="text-xs text-muted-foreground">{GROUP_LIMITS_NOTE}</p>
      </section>
      {group.visibility === "public" ? (
        <section aria-label="Recent messages" className="flex h-[min(60svh,560px)] flex-col overflow-hidden rounded-card border bg-card">
          <p className="border-b px-4 py-2 text-sm text-muted-foreground">Recent messages. Join to reply, react and see photos and files.</p>
          <ChatThread
            className="relative min-h-0 flex-1"
            messages={preview.map(toChatMessage)}
            currentUserId={me}
            timeZone={timeZone}
            readOnly
            onReact={noop}
            onReply={noop}
            onEdit={noop}
            onDelete={noop}
            onRetry={noop}
            empty={<p className="m-auto py-12 text-center text-muted-foreground">No messages yet. Join and say hello.</p>}
          />
        </section>
      ) : (
        <EmptyState icon={LockIcon} title="This group is private" description="Only members can see its messages. Ask to join and an admin will review your request." />
      )}
      <ResponsiveDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Ask to join ${group.name}`}
        description="An admin will see your request and your name."
        footer={
          <>
            <Button variant="outline" className="h-11" onClick={() => setAsking(false)}>
              Cancel
            </Button>
            <Button className="h-11" disabled={busy || note.length > 300} onClick={() => void join(note.trim() || undefined)}>
              {busy ? <Spinner aria-hidden /> : null}
              Send request
            </Button>
          </>
        }
      >
        <Field data-invalid={note.length > 300}>
          <FieldLabel htmlFor="join-msg">Message to the admins (optional)</FieldLabel>
          <Textarea placeholder="Say hello to the admins" id="join-msg" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="text-base md:text-sm" />
          <FieldDescription>{note.length > 300 ? "Keep your message under 300 characters." : `${300 - note.length} characters left`}</FieldDescription>
        </Field>
      </ResponsiveDialog>
    </div>
  );
}
