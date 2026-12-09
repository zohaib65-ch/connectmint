"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { formatInZone } from "@/lib/format/date";
import { StatusBadge } from "../display/StatusBadge";
import type { Poll } from "./types";

export type PollCardProps = {
  poll: Poll;
  timeZone: string;
  onVote: (optionIds: string[]) => Promise<void>;
  /** Shown only when provided (poll owner or moderator). */
  onClose?: () => void;
};

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/** Why voting is blocked, or null when the user can vote. */
export function pollBlockedReason(poll: Poll): string | null {
  if (poll.closed) return "This poll is closed.";
  if (poll.myVotes.length > 0 && !poll.allowChange) return "You've voted. Votes can't be changed on this poll.";
  return null;
}

export function PollCard({ poll, timeZone, onVote, onClose }: PollCardProps) {
  const [selected, setSelected] = useState<string[]>(poll.myVotes);
  const [pending, setPending] = useState(false);
  const groupId = useId();
  const blocked = pollBlockedReason(poll);
  const showResults = poll.closed || poll.myVotes.length > 0;
  const canSubmit = !blocked && !pending && selected.length > 0 && !sameSet(selected, poll.myVotes);

  async function vote() {
    if (!canSubmit) return;
    setPending(true);
    try {
      await onVote(selected);
    } catch {
      toast.add({ title: "Vote not saved", description: "Check your connection and try again.", type: "error" });
    } finally {
      setPending(false);
    }
  }

  const toggle = (id: string, checked: boolean) =>
    setSelected((current) => (checked ? [...current, id] : current.filter((value) => value !== id)));

  return (
    <section aria-labelledby={`${groupId}-q`} className="flex flex-col gap-3 rounded-card border border-border bg-card p-4 shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`${groupId}-q`} className="font-heading text-base font-semibold">
          {poll.question}
        </h3>
        {poll.closed ? <StatusBadge status="closed" size="sm" /> : null}
      </header>
      <p className="text-[13px] text-muted-foreground">
        {poll.multiple ? (poll.maxChoices ? `Choose up to ${poll.maxChoices}.` : "Choose one or more.") : "Choose one."} {poll.anonymous ? "Votes are anonymous." : "Others can see how you voted."}
      </p>

      {poll.multiple ? (
        <div role="group" aria-labelledby={`${groupId}-q`} className="flex flex-col gap-3">
          {poll.options.map((option) => (
            <Field key={option.id} orientation="horizontal" data-disabled={Boolean(blocked) || undefined}>
              <Checkbox
                id={`${groupId}-${option.id}`}
                checked={selected.includes(option.id)}
                onCheckedChange={(checked) => toggle(option.id, Boolean(checked))}
                disabled={Boolean(blocked) || (!selected.includes(option.id) && poll.maxChoices !== undefined && selected.length >= poll.maxChoices)}
                aria-labelledby={`${groupId}-${option.id}-label`}
              />
              <FieldLabel id={`${groupId}-${option.id}-label`} htmlFor={`${groupId}-${option.id}`} className="font-normal">
                {option.label}
              </FieldLabel>
            </Field>
          ))}
        </div>
      ) : (
        <RadioGroup
          aria-labelledby={`${groupId}-q`}
          value={selected[0] ?? null}
          onValueChange={(value) => setSelected(value ? [String(value)] : [])}
          disabled={Boolean(blocked)}
        >
          {poll.options.map((option) => (
            <Field key={option.id} orientation="horizontal">
              <RadioGroupItem id={`${groupId}-${option.id}`} value={option.id} aria-labelledby={`${groupId}-${option.id}-label`} />
              <FieldLabel id={`${groupId}-${option.id}-label`} htmlFor={`${groupId}-${option.id}`} className="font-normal">
                {option.label}
              </FieldLabel>
            </Field>
          ))}
        </RadioGroup>
      )}

      {showResults ? (
        <ul aria-label="Results" className="flex flex-col gap-2">
          {poll.options.map((option) => {
            const pct = poll.totalVoters ? Math.round((option.votes / poll.totalVoters) * 100) : 0;
            return (
              <li key={option.id} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2 text-[13px]">
                  <span>{option.label}</span>
                  <span className="tabular text-muted-foreground">
                    {option.votes} {option.votes === 1 ? "vote" : "votes"} ({pct}%)
                  </span>
                </div>
                <Progress value={pct} aria-label={`${option.label}: ${pct}%`} />
              </li>
            );
          })}
        </ul>
      ) : null}

      <footer className="flex flex-wrap items-center gap-2">
        {blocked ? null : (
          <Button className="h-11" onClick={vote} disabled={!canSubmit} aria-busy={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            {poll.myVotes.length > 0 ? "Change vote" : "Vote"}
          </Button>
        )}
        {onClose && !poll.closed ? (
          <Button variant="outline" className="h-11" onClick={onClose}>
            Close poll
          </Button>
        ) : null}
        <p className="ms-auto text-[13px] text-muted-foreground">
          {/* Counts are hidden until the viewer votes or the poll closes (the API omits them), so don't claim 0. */}
          {showResults ? (
            <>
              <span className="tabular">{poll.totalVoters}</span> {poll.totalVoters === 1 ? "person has" : "people have"} voted
            </>
          ) : (
            "Results show after you vote"
          )}
          {poll.closesAt && !poll.closed ? (
            <>
              . Closes{" "}
              <time dateTime={poll.closesAt} className="tabular">
                {formatInZone(poll.closesAt, "datetime", timeZone)}
              </time>
            </>
          ) : null}
        </p>
      </footer>
      {blocked ? <p className="text-[13px] text-muted-foreground">{blocked}</p> : null}
    </section>
  );
}
