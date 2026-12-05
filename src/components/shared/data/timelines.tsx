import { CheckIcon, CircleDashedIcon, CircleDotIcon, Undo2Icon, XIcon } from "lucide-react";
import { formatInZone } from "@/lib/format/date";
import { cn } from "@/lib/utils";

export type StageState = "done" | "current" | "upcoming" | "rejected";

export type Stage = {
  id: string;
  label: string;
  state: StageState;
  actor?: string;
  at?: string;
  comment?: string;
  /** Stages that run in parallel (e.g. finance and facility review) share a group. */
  parallel?: Stage[];
};

const stageIcon = { done: CheckIcon, current: CircleDotIcon, upcoming: CircleDashedIcon, rejected: XIcon } as const;
const stageTone = {
  done: "bg-primary text-primary-foreground border-primary",
  current: "bg-card text-info border-info",
  upcoming: "bg-card text-muted-foreground border-border",
  rejected: "bg-destructive text-primary-foreground border-destructive",
} as const;
const stateLabel = { done: "Done", current: "In progress", upcoming: "Not started", rejected: "Returned for revision" } as const;

function StageRow({ stage, timeZone }: { stage: Stage; timeZone: string }) {
  const Icon = stageIcon[stage.state];
  return (
    <div className="flex gap-3">
      <span className={cn("mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border", stageTone[stage.state])}>
        <Icon aria-hidden className="size-3.5" />
      </span>
      <div className="min-w-0 pb-4">
        <p className="font-medium">
          {stage.label}
          <span className="sr-only">: {stateLabel[stage.state]}</span>
        </p>
        {stage.actor || stage.at ? (
          <p className="text-[13px] text-muted-foreground">
            {stage.actor}
            {stage.actor && stage.at ? ", " : ""}
            {stage.at ? (
              <time dateTime={stage.at} className="tabular">
                {formatInZone(stage.at, "datetime", timeZone)}
              </time>
            ) : null}
          </p>
        ) : null}
        {stage.comment ? <p className="mt-1 rounded-control bg-muted px-3 py-2 text-sm">{stage.comment}</p> : null}
      </div>
    </div>
  );
}

/** Approval flow with parallel stages and rejection loops. */
export function ApprovalTimeline({ stages, timeZone }: { stages: Stage[]; timeZone: string }) {
  return (
    <ol className="relative space-y-0 before:absolute before:left-3 before:top-3 before:bottom-3 before:w-px before:bg-border">
      {stages.map((stage) => (
        <li key={stage.id} className="relative">
          {stage.parallel ? (
            <div>
              <p className="mb-2 pl-9 text-[13px] text-muted-foreground">{stage.label}, in parallel</p>
              <div className="grid gap-x-6 sm:grid-cols-2">
                {stage.parallel.map((p) => (
                  <StageRow key={p.id} stage={p} timeZone={timeZone} />
                ))}
              </div>
            </div>
          ) : (
            <StageRow stage={stage} timeZone={timeZone} />
          )}
        </li>
      ))}
    </ol>
  );
}

export type AuditEntry = {
  id: string;
  actor: string;
  action: string;
  at: string;
  reason?: string;
  change?: { field: string; from: string; to: string }[];
  reversalOf?: string;
};

/** Immutable history. Reversals are new entries that point at the entry they reverse. */
export function AuditTimeline({ entries, timeZone }: { entries: AuditEntry[]; timeZone: string }) {
  return (
    <ol className="divide-y rounded-card border bg-card shadow-card">
      {entries.map((entry) => (
        <li key={entry.id} id={`audit-${entry.id}`} className="space-y-1 px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p>
              <span className="font-medium">{entry.actor}</span> {entry.action}
            </p>
            <time dateTime={entry.at} className="text-[13px] text-muted-foreground tabular">
              {formatInZone(entry.at, "datetime", timeZone)}
            </time>
          </div>
          {entry.reversalOf ? (
            <p className="flex items-center gap-1 text-[13px] text-muted-foreground">
              <Undo2Icon aria-hidden className="size-3.5" />
              Reverses{" "}
              <a className="underline underline-offset-2" href={`#audit-${entry.reversalOf}`}>
                an earlier entry
              </a>
            </p>
          ) : null}
          {entry.change?.map((c) => (
            <p key={c.field} className="text-sm">
              {c.field}: <span className="text-muted-foreground line-through">{c.from}</span> to <span>{c.to}</span>
            </p>
          ))}
          {entry.reason ? <p className="text-sm text-muted-foreground">Reason: {entry.reason}</p> : null}
        </li>
      ))}
    </ol>
  );
}
