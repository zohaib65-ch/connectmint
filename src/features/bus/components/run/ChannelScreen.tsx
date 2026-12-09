"use client";

// BUS-08 Bus participant channel: automatic versioned roster-change posts (time, version, bus, route, summary; counts
// only, no child names) and coordinator announcements. Families and volunteers read; coordinators post.

import { MegaphoneIcon, RefreshCwIcon } from "lucide-react";
import { useCallback, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { BusChannel } from "@/lib/api/domains/bus/types";
import { formatInZone, localDateInZone } from "@/lib/format/date";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { deleteChannelPostAction, loadChannelAction, postChannelAction } from "../../actions";
import { newKey, useBusAction } from "../BusClient";

export function ChannelScreen({ ctx, channel: initial }: { ctx: { campId: string; busBase: string; timeZone: string }; channel: BusChannel }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const [ch, setCh] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setCh(initial);
  }
  const [body, setBody] = useState("");
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    const r = await loadChannelAction({ campId: ctx.campId, busId: ch.bus.id });
    if (r.ok) setCh(r.data);
  }, [ctx.campId, ch.bus.id]);
  useRealtime(`bus:${ch.bus.id}:channel`, () => void reload());
  const today = localDateInZone(new Date(), ctx.timeZone);

  return (
    <div className="grid gap-6">
      {!online ? <OfflineBanner message="You're offline. Showing the posts loaded earlier." /> : null}
      {ch.canOpenManifest ? (
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`${ctx.busBase}/manifest/${ch.bus.id}/${today}/am`} variant="outline" className="min-h-11">
            Today&apos;s AM manifest
          </ButtonLink>
          <ButtonLink href={`${ctx.busBase}/manifest/${ch.bus.id}/${today}/pm`} variant="outline" className="min-h-11">
            Today&apos;s PM manifest
          </ButtonLink>
        </div>
      ) : null}
      {ch.canPost ? (
        <SectionCard title="Announcement">
          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="ch-body">Message to {ch.bus.name} families and volunteers</Label>
              <Textarea placeholder="Write a message" id="ch-body" value={body} maxLength={2000} onChange={(e) => { setBody(e.target.value); setError(null); }} aria-invalid={Boolean(error)} />
            </div>
            <Label className="flex min-h-11 items-center gap-3">
              <Switch checked={urgent} onCheckedChange={(v) => setUrgent(Boolean(v))} /> Urgent (sends a push notification)
            </Label>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
            <div>
              <OnlineOnly reason="Posting needs a connection.">
                <Button
                  className="min-h-11"
                  disabled={busy === "post"}
                  onClick={async () => {
                    if (!body.trim()) return setError("Write the announcement.");
                    const r = await exec("post", () => postChannelAction({ campId: ctx.campId, busId: ch.bus.id, key: newKey(), body: body.trim(), urgent }), { refresh: false, success: "Announcement posted" });
                    if (r.ok) {
                      setBody("");
                      setUrgent(false);
                      void reload();
                    }
                  }}
                >
                  Post announcement
                </Button>
              </OnlineOnly>
            </div>
          </div>
        </SectionCard>
      ) : null}
      <SectionCard title="Posts">
        {ch.items.length ? (
          <ol className="grid gap-3">
            {ch.items.map((p) => (
              <li key={p.id} className="rounded-lg border p-4">
                <div className="flex flex-wrap items-center gap-2">
                  {p.kind === "roster_change" ? <RefreshCwIcon className="size-4 text-muted-foreground" aria-hidden /> : <MegaphoneIcon className="size-4 text-muted-foreground" aria-hidden />}
                  <span className="font-medium">{p.kind === "roster_change" ? `Roster version ${p.version}` : (p.author?.name ?? "Coordinator")}</span>
                  {p.urgent ? <StatusBadge status="emergency" label="Urgent" size="sm" /> : null}
                  <span className="text-sm text-muted-foreground">
                    {formatInZone(p.createdAt, "datetime", ctx.timeZone)} · {p.busName}, {p.routeName}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-line">{p.kind === "roster_change" ? p.summary : p.body}</p>
                {p.canDelete ? (
                  <ConfirmDialog
                    trigger={<Button size="sm" variant="ghost" className="mt-2 min-h-11">Remove</Button>}
                    title="Remove this announcement?"
                    description="It disappears for everyone on this bus."
                    confirmLabel="Remove"
                    tone="destructive"
                    onConfirm={async () => (await exec(`d-${p.id}`, () => deleteChannelPostAction({ campId: ctx.campId, busId: ch.bus.id, postId: p.id }), { refresh: false, success: "Announcement removed", onOk: () => void reload() })).ok}
                  />
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState icon={MegaphoneIcon} title="No posts yet" description="Roster changes and coordinator announcements for this bus appear here." />
        )}
      </SectionCard>
    </div>
  );
}
