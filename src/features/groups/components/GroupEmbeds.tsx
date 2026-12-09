"use client";

import { useState } from "react";
import { CalendarIcon, MapPinIcon, UsersIcon } from "lucide-react";
import { PollCard } from "@/components/shared/feeds/PollCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { GroupEvent, GroupPoll, RsvpStatus } from "@/lib/api/domains/groups/types";
import { formatInZone } from "@/lib/format/date";
import { closePollAction, retractVoteAction, rsvpAction, votePollAction } from "../actions";
import { rsvpLabels } from "../labels";

type Ctx = { campId: string; groupId: string; timeZone: string; online: boolean };

/** Poll inside a chat message, with voters for non-anonymous polls and "Remove my vote". */
export function GroupPollEmbed({ poll, ctx, onChange }: { poll: GroupPoll; ctx: Ctx; onChange: (p: GroupPoll) => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-2 w-full max-w-sm space-y-2">
      <PollCard
        key={`${poll.id}-${poll.myVotes.join(",")}-${poll.closed}`}
        poll={poll}
        timeZone={ctx.timeZone}
        onVote={async (optionIds) => {
          // PollCard shows its own generic toast on a throw, so specific failures toast here and return.
          if (!ctx.online) return void toast.add({ title: "You're offline. Connect to vote.", type: "error" });
          const r = await votePollAction({ campId: ctx.campId, groupId: ctx.groupId, pollId: poll.id, optionIds });
          if (!r.ok) return void toast.add({ title: r.problem.detail ?? "Couldn't record your vote.", type: "error" });
          onChange(r.data);
        }}
        onClose={
          poll.canClose && !poll.closed
            ? async () => {
                const r = await closePollAction({ campId: ctx.campId, groupId: ctx.groupId, pollId: poll.id });
                if (!r.ok) return void toast.add({ title: r.problem.detail ?? "Couldn't close the poll.", type: "error" });
                onChange(r.data);
                toast.add({ title: "Poll closed. Results are final.", type: "success" });
              }
            : undefined
        }
      />
      {!poll.anonymous && (poll.closed || poll.myVotes.length > 0) ? (
        <ul className="space-y-0.5 px-1 text-xs text-muted-foreground" aria-label="Who voted">
          {poll.options
            .filter((o) => o.voters?.length)
            .map((o) => (
              <li key={o.id}>
                <span className="font-medium text-foreground">{o.label}:</span> {o.voters!.map((v) => v.name).join(", ")}
              </li>
            ))}
        </ul>
      ) : poll.anonymous ? (
        <p className="px-1 text-xs text-muted-foreground">Anonymous poll. No one can see how you voted.</p>
      ) : null}
      {poll.allowChange && !poll.closed && poll.myVotes.length ? (
        <Button
          variant="link"
          className="h-auto px-1 text-xs"
          disabled={busy || !ctx.online}
          onClick={async () => {
            setBusy(true);
            const r = await retractVoteAction({ campId: ctx.campId, groupId: ctx.groupId, pollId: poll.id });
            setBusy(false);
            if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't remove your vote.", type: "error" });
            onChange(r.data);
          }}
        >
          Remove my vote
        </Button>
      ) : null}
    </div>
  );
}

/** Going / Maybe / Can't go with optional guests. Used in chat embeds and on the Plan tab. */
export function RsvpControl({ event, ctx, onChange }: { event: GroupEvent; ctx: Ctx; onChange: (e: GroupEvent) => void }) {
  const [busy, setBusy] = useState(false);
  const [guests, setGuests] = useState(event.myRsvp?.guests ?? 0);
  const closed = event.rsvpClosed || event.past || event.cancelled;
  const full = event.capacity !== undefined && event.going >= event.capacity && event.myRsvp?.status !== "going";

  async function send(status: RsvpStatus, g = guests) {
    if (!ctx.online) return toast.add({ title: "You're offline. Connect to RSVP.", type: "error" });
    setBusy(true);
    const r = await rsvpAction({ campId: ctx.campId, groupId: ctx.groupId, eventId: event.id, status, guests: status === "going" ? g : 0 });
    setBusy(false);
    if (!r.ok) {
      toast.add({ title: r.problem.detail ?? "Couldn't save your RSVP.", type: "error" });
      const current = r.problem.current as GroupEvent | undefined;
      if (current?.id) onChange(current);
      return;
    }
    onChange(r.data);
  }

  if (closed)
    return (
      <p className="text-sm text-muted-foreground">
        {event.cancelled ? "This event was cancelled." : event.past ? "This event has ended." : "RSVPs have closed."}
        {event.myRsvp ? ` You said: ${rsvpLabels[event.myRsvp.status]}.` : ""}
      </p>
    );

  return (
    <div className="space-y-2">
      <ToggleGroup
        variant="outline"
        aria-label={`RSVP to ${event.title}`}
        value={event.myRsvp ? [event.myRsvp.status] : []}
        onValueChange={(v: string[]) => v[0] && void send(v[0] as RsvpStatus)}
        disabled={busy}
        className="w-full"
      >
        {(["going", "maybe", "not_going"] as const).map((s) => (
          <ToggleGroupItem key={s} value={s} className="h-11 flex-1" disabled={s === "going" && full}>
            {rsvpLabels[s]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {busy ? (
        <span className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
          <Spinner aria-hidden /> Saving
        </span>
      ) : null}
      {full ? <p className="text-xs text-muted-foreground">This event is full.</p> : null}
      {event.allowGuests && event.myRsvp?.status === "going" ? (
        <div className="flex items-center gap-2">
          <Label htmlFor={`guests-${event.id}`} className="text-sm">
            Guests
          </Label>
          <Select
            value={String(guests)}
            onValueChange={(v) => {
              const n = Number(v ?? 0);
              setGuests(n);
              void send("going", n);
            }}
          >
            <SelectTrigger id={`guests-${event.id}`} className="h-11 w-24">
              <SelectValue placeholder="Choose one" />
            </SelectTrigger>
            <SelectContent>
              {[0, 1, 2, 3, 4, 5].map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
    </div>
  );
}

export function eventWhen(e: GroupEvent, timeZone: string) {
  const day = formatInZone(e.date, "date", timeZone);
  return `${day}, ${e.startTime}${e.endTime ? `–${e.endTime}` : ""}`;
}

/** Event card inside a chat message. */
export function GroupEventEmbed({ event, ctx, onChange }: { event: GroupEvent; ctx: Ctx; onChange: (e: GroupEvent) => void }) {
  return (
    <div className="mt-2 w-full max-w-sm space-y-3 rounded-card border bg-card p-3 text-card-foreground">
      <div className="flex items-start gap-2">
        <p className="flex-1 font-semibold">{event.title}</p>
        {event.cancelled ? <StatusBadge status="cancelled" /> : null}
      </div>
      <ul className="space-y-1 text-sm text-muted-foreground">
        <li className="flex items-center gap-2">
          <CalendarIcon aria-hidden className="size-4" />
          {eventWhen(event, ctx.timeZone)}
        </li>
        {event.location ? (
          <li className="flex items-center gap-2">
            <MapPinIcon aria-hidden className="size-4" />
            {event.location}
          </li>
        ) : null}
        <li className="flex items-center gap-2">
          <UsersIcon aria-hidden className="size-4" />
          {event.going} going{event.capacity ? ` of ${event.capacity}` : ""} · {event.maybe} maybe
        </li>
      </ul>
      <RsvpControl event={event} ctx={ctx} onChange={onChange} />
    </div>
  );
}
