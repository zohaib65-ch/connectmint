"use client";

import { EllipsisIcon, MailIcon } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Composer } from "@/components/shared/feeds/Composer";
import { MediaViewer } from "@/components/shared/feeds/MediaViewer";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { CrewMember, MaintenanceMessage, MaintenanceRequest, RequestAction, TimelineEntry } from "@/lib/api/domains/maintenance/types";
import { formatInZone } from "@/lib/format/date";
import { makeUploader } from "@/lib/uploads/upload";
import { cn } from "@/lib/utils";
import { CalendarClockIcon, FlagIcon, GaugeIcon, MapPinIcon, MessageSquareIcon, NotebookPenIcon, WrenchIcon } from "lucide-react";
import { InitialsAvatar } from "@/components/shared/media/InitialsAvatar";
import { sendMessageAction } from "../actions";
import { describeAccessTimes, timelineVerb, urgencyBadge } from "../labels";
import { LinkTabs, RequestBadges, useLiveRefresh, visitText } from "./common";
import { useRequestDialogs, type DialogKind } from "./RequestDialogs";

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  meId: string;
  tab: "messages" | "notes" | "timeline";
  request: MaintenanceRequest;
  messages: MaintenanceMessage[];
  internal: MaintenanceMessage[];
  timeline: TimelineEntry[];
  crew: CrewMember[];
};

type Act = { id: RequestAction | "complete"; label: string; d: DialogKind; destructive?: boolean };

function actionsFor(r: MaintenanceRequest): Act[] {
  const has = (a: RequestAction) => r.allowedActions.includes(a);
  const list: Act[] = [];
  if (r.viewerRole === "crew" && r.allowedTransitions.includes("completed"))
    list.push({ id: "complete", label: "Mark complete", d: { kind: "status", preset: "completed" } });
  if (has("update_status")) list.push({ id: "update_status", label: "Update status", d: { kind: "status" } });
  if (has("confirm_resolved")) list.push({ id: "confirm_resolved", label: "Confirm it's fixed", d: { kind: "confirm" } });
  if (has("assign")) list.push({ id: "assign", label: r.assignee ? "Reassign" : "Assign", d: { kind: "assign" } });
  if (has("close")) list.push({ id: "close", label: "Close request", d: { kind: "close" } });
  if (has("reopen")) list.push({ id: "reopen", label: "Reopen request", d: { kind: "reopen" } });
  if (has("triage"))
    list.push(
      { id: "triage", label: "Prioritise", d: { kind: "priority" } },
      { id: "triage", label: "Schedule visit", d: { kind: "schedule" } },
    );
  if (has("escalate")) list.push({ id: "escalate", label: "Escalate", d: { kind: "escalate" } });
  if (has("clear_escalation")) list.push({ id: "clear_escalation", label: "Clear escalation", d: { kind: "clear" } });
  if (has("edit")) list.push({ id: "edit", label: "Edit details", d: { kind: "edit" } });
  if (has("add_photos")) list.push({ id: "add_photos", label: "Add photos", d: { kind: "photos" } });
  if (has("cancel")) list.push({ id: "cancel", label: "Cancel request", d: { kind: "cancel" }, destructive: true });
  return list;
}

/** MNT-03 body: summary, role actions, Messages / Internal notes / Timeline, live updates. */
export function RequestDetail({ campId, base, timeZone, meId, tab, request: r, messages, internal, timeline, crew }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [conflict, setConflict] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [viewer, setViewer] = useState<number | null>(null);
  const dialogs = useRequestDialogs({ campId, timeZone, crew }, (msg) => setConflict(msg));
  useLiveRefresh(`maintenance:request:${r.id}`, (data) => {
    if (typeof data.statusLabel === "string") setAnnounce(`Status changed to ${data.statusLabel}`);
  });

  const staffSide = r.viewerRole !== "household";
  const acts = actionsFor(r);
  const [primary, ...more] = acts;
  const offlineReason = "You're offline. Connect to send messages or update this request.";
  const location =
    r.location.type === "house" ? (
      <span className="inline-flex flex-wrap items-center gap-2">
        <HouseChip number={r.location.houseNumber ?? ""} />
        {r.location.details}
      </span>
    ) : (
      `${r.location.areaName ?? "Common area"}${r.location.details ? `, ${r.location.details}` : ""}`
    );
  const tiles = [
    { label: "Category", icon: WrenchIcon, value: r.category.name },
    { label: "Urgency", icon: GaugeIcon, value: <StatusBadge {...urgencyBadge[r.urgency]} size="sm" /> },
    { label: "Location", icon: MapPinIcon, value: location },
    {
      label: "Submitted",
      icon: CalendarClockIcon,
      value: <time dateTime={r.createdAt}>{formatInZone(r.createdAt, "datetime", timeZone)}</time>,
    },
    ...(r.priority ? [{ label: "Priority", icon: FlagIcon, value: r.priority }] : []),
  ];
  const visitFacts = [
    { label: "Scheduled visit", value: visitText(r.scheduledVisit, timeZone) ?? "Not scheduled" },
    { label: "Access times", value: describeAccessTimes(r.accessTimes) },
    ...(r.location.type === "house" ? [{ label: "Someone must be home", value: r.someoneHome ? "Yes" : "No" }] : []),
    ...(r.accessNotes ? [{ label: "Access notes", value: r.accessNotes }] : []),
  ];
  const requesterName = r.requester.name ?? r.requester.firstName ?? "Resident";

  const send = (visibility: "resident" | "internal") => async (body: string, files: File[]) => {
    const uploader = makeUploader(campId, "chat_media");
    const ids: string[] = [];
    for (const f of files) ids.push((await uploader(f, () => undefined)).uploadId);
    const res = await sendMessageAction(campId, r.id, { visibility, body, attachmentUploadIds: ids }, crypto.randomUUID());
    if (!res.ok) {
      setConflict(res.problem.detail ?? res.problem.errors?.[0]?.message ?? "Message not sent. Try again.");
      throw new Error(res.problem.code);
    }
    if (visibility === "internal") toast.add({ title: "Note added", type: "success" });
    router.refresh();
  };

  const closed = r.status === "closed" || r.status === "cancelled";
  const thread = (items: MaintenanceMessage[], visibility: "resident" | "internal") => (
    <div className="flex flex-col gap-4 rounded-card border bg-card p-4 shadow-card sm:p-5">
      {visibility === "internal" ? (
        <p className="rounded-control bg-secondary px-3 py-2 text-sm text-foreground">Only crew and coordinators see these notes.</p>
      ) : null}
      {items.length === 0 ? (
        <EmptyState
          icon={visibility === "internal" ? NotebookPenIcon : MessageSquareIcon}
          title={visibility === "internal" ? "Internal notes show here" : "Messages about this request show here"}
          description={
            visibility === "internal"
              ? "Add a note for the crew or coordinators."
              : "No one has written yet. Send a message if you have something to add."
          }
        />
      ) : (
        <ol aria-label={visibility === "internal" ? "Internal notes" : "Messages"} className="flex flex-col gap-3">
          {items.map((m) => {
            const own = m.author.id === meId;
            return (
              <li key={m.id} className={cn("flex max-w-[85%] gap-2", own && "flex-row-reverse self-end")}>
                <InitialsAvatar name={m.author.name} size={32} className="mt-5" />
                <div className={cn("flex min-w-0 flex-col gap-1", own && "items-end")}>
                  <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                    <span className="font-medium text-foreground">{own ? "You" : m.author.name}</span>
                    <span>{m.author.role}</span>
                    {m.via === "email" ? (
                      <Badge variant="secondary" className="gap-1">
                        <MailIcon aria-hidden className="size-3" />
                        Sent by email
                      </Badge>
                    ) : null}
                    <time dateTime={m.createdAt}>{formatInZone(m.createdAt, "datetime", timeZone)}</time>
                  </span>
                  <p
                    className={cn(
                      "rounded-card px-3 py-2 text-sm whitespace-pre-wrap",
                      own ? "rounded-se-sm bg-primary text-primary-foreground" : "rounded-ss-sm bg-accent text-foreground",
                    )}
                  >
                    {m.body}
                  </p>
                  {m.attachments.map((a) => (
                    <span key={a.uploadId} className="text-[13px] text-muted-foreground">
                      Attachment: {a.name}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {true ? (
        <Composer
          key={`${visibility}-${items.length}`}
          onSend={send(visibility)}
          label={visibility === "internal" ? "Internal note" : "Message"}
          placeholder={visibility === "internal" ? "Add a note for crew and coordinators" : "Write a message"}
          allowAttachments
          accept="image/*,application/pdf"
          disabledReason={
            !online
              ? offlineReason
              : closed && visibility === "resident"
                ? "This request is closed. Reopen it to send a message."
                : undefined
          }
        />
      ) : null}
    </div>
  );

  const timelineList = (
    <ol aria-label="Status timeline" className="flex flex-col">
      {timeline.map((t, i) => (
        <li
          key={t.id}
          className={cn(
            "relative space-y-1 ps-7 pb-5 last:pb-0 before:absolute before:start-[5px] before:top-1.5 before:size-3 before:rounded-full before:border-2 before:border-primary before:bg-card",
            i === 0 && "before:bg-primary",
            "after:absolute after:start-[10px] after:top-5 after:bottom-0 after:w-0.5 after:bg-border last:after:hidden",
          )}
        >
          <p className="text-sm">
            <span className="font-medium">{t.actor.name}</span> <span className="text-muted-foreground">({t.actor.role})</span>{" "}
            {timelineVerb(t.type, t.from, t.to)}
          </p>
          <time dateTime={t.occurredAt} className="block text-[13px] text-muted-foreground tabular">
            {formatInZone(t.occurredAt, "datetime", timeZone)}
          </time>
          {t.note ? <p className="text-sm text-muted-foreground">{t.note}</p> : null}
        </li>
      ))}
    </ol>
  );

  const tabHref = (t: string) => `${base}/maintenance/${r.id}?tab=${t}`;
  const tabs = [
    { id: "messages", label: "Messages", href: tabHref("messages") },
    ...(staffSide ? [{ id: "notes", label: "Internal notes", href: tabHref("notes") }] : []),
    { id: "timeline", label: "Timeline", href: tabHref("timeline") },
  ];
  const current = tab === "notes" && !staffSide ? "messages" : tab;
  const photoItems = r.photos.map((p, i) => ({
    id: p.uploadId,
    kind: "image" as const,
    src: p.url,
    alt: `Photo ${i + 1} of ${r.reference}`,
  }));

  return (
    <div className="flex flex-col gap-4">
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      <RequestBadges request={r} urgency priority={false} />
      {conflict ? (
        <Alert className="border-attention bg-attention-soft">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground">
            {conflict}
            <Button variant="outline" size="sm" className="h-11" onClick={() => setConflict(null)}>
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-8">
          <section aria-label="Request details" className="flex flex-col gap-5 rounded-card border bg-card p-4 shadow-card sm:p-6">
            <h2 className="text-lg font-semibold text-primary">What&apos;s wrong</h2>
            <p className="whitespace-pre-wrap">{r.description}</p>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {tiles.map(({ label, icon: Icon, value }) => (
                <div key={label} className="flex items-start gap-3 rounded-card bg-muted/60 p-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                    <dd className="text-sm font-medium">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            {photoItems.length ? (
              <ul aria-label="Photos" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {photoItems.map((p, i) => (
                  <li key={p.id}>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setViewer(i)}
                      className="block aspect-square h-auto w-full overflow-hidden rounded-card border p-0"
                    >
                      <Image src={p.src} alt={p.alt} width={160} height={160} unoptimized className="size-full object-cover" />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
          {acts.length ? (
            <div className="sticky top-14 z-10 -mx-4 flex flex-wrap items-start gap-2 border-y bg-background px-4 py-2 lg:static lg:mx-0 lg:border-0 lg:p-0">
              {!online ? <p className="w-full text-[13px] text-muted-foreground">{offlineReason}</p> : null}
              {primary ? (
                <Button
                  className="h-11"
                  disabled={!online}
                  variant={primary.destructive ? "destructive" : "default"}
                  onClick={() => dialogs.open(primary.d, r)}
                >
                  {primary.label}
                </Button>
              ) : null}
              {more.slice(0, 2).map((a) => (
                <Button
                  key={a.label}
                  variant="outline"
                  className="hidden h-11 lg:inline-flex"
                  disabled={!online}
                  onClick={() => dialogs.open(a.d, r)}
                >
                  {a.label}
                </Button>
              ))}
              {more.length ? (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="outline" className={cn("h-11", more.length <= 2 && "lg:hidden")} disabled={!online} />}
                  >
                    <EllipsisIcon aria-hidden />
                    More actions
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {more.map((a, i) => (
                      <DropdownMenuItem
                        key={a.label}
                        className={cn("min-h-11", i < 2 && "lg:hidden")}
                        variant={a.destructive ? "destructive" : "default"}
                        onClick={() => dialogs.open(a.d, r)}
                      >
                        {a.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
              {r.reopenBlockedReason && !r.allowedActions.includes("reopen") ? (
                <span className="inline-flex flex-col gap-1">
                  <Button variant="outline" className="h-11" disabled>
                    Reopen request
                  </Button>
                  <span className="text-[13px] text-muted-foreground">{r.reopenBlockedReason}</span>
                </span>
              ) : null}
            </div>
          ) : r.reopenBlockedReason ? (
            <span className="inline-flex flex-col items-start gap-1">
              <Button variant="outline" className="h-11" disabled>
                Reopen request
              </Button>
              <span className="text-[13px] text-muted-foreground">{r.reopenBlockedReason}</span>
            </span>
          ) : null}
          <LinkTabs label="Request sections" current={current} tabs={tabs} />
          {current === "messages" ? (
            thread(messages, "resident")
          ) : current === "notes" ? (
            thread(internal, "internal")
          ) : (
            <div className="rounded-card border bg-card p-4 shadow-card lg:hidden">{timelineList}</div>
          )}
          {current === "timeline" ? (
            <p className="hidden text-sm text-muted-foreground lg:block">The timeline is in the right column.</p>
          ) : null}
        </div>
        <aside aria-label="Request summary" className="flex flex-col gap-4 lg:col-span-4">
          <section className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
            <h2 className="text-base font-semibold text-primary">People</h2>
            <div className="flex items-center gap-3">
              <InitialsAvatar name={requesterName} size={40} />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Requested by</p>
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {requesterName}
                  {!r.requester.name ? <HouseChip number={r.requester.houseNumber} /> : null}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 border-t pt-3">
              <InitialsAvatar name={r.assignee?.name} size={40} />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Assigned to</p>
                <p className={cn("font-medium", !r.assignee && "text-muted-foreground")}>{r.assignee?.name ?? "Not assigned yet"}</p>
              </div>
            </div>
          </section>
          <section className="flex flex-col gap-3 rounded-card border bg-card p-4 shadow-card">
            <h2 className="text-base font-semibold text-primary">Visit and access</h2>
            <MetaList items={visitFacts} />
          </section>
          <section aria-label="Timeline" className="hidden flex-col gap-3 rounded-card border bg-card p-4 shadow-card lg:flex">
            <h2 className="text-base font-semibold text-primary">Timeline</h2>
            <div className="max-h-[60vh] overflow-y-auto pe-1">{timelineList}</div>
          </section>
        </aside>
      </div>
      {dialogs.element}
      <MediaViewer
        items={photoItems}
        open={viewer !== null}
        onOpenChange={(o) => !o && setViewer(null)}
        index={viewer ?? 0}
        onIndexChange={setViewer}
      />
    </div>
  );
}
