"use client";

// BusinessConnect AI (Business Pro). Rule-based in mock mode: rota suggestions from coverage gaps, summaries of a
// conversation or pasted meeting notes, tasks pulled from messages, and reminders from compliance and stock. Built on
// the AI Elements patterns (AiTurn, Suggestions, Loader, PromptInput, Confirmation). Nothing changes until a person
// presses the confirm button, and the confirmed action goes through the same rules as doing it by hand.

import { useState } from "react";
import { BellIcon, CalendarClockIcon, CheckIcon, ListChecksIcon, SparklesIcon } from "lucide-react";
import { AiTurn, Loader, Suggestions } from "@/components/shared/ai/elements";
import { Confirmation, type ConfirmationState } from "@/components/shared/ai/Confirmation";
import { PromptInput } from "@/components/shared/ai/PromptInput";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateInput, SelectInput, TextInput, useAdminWrite } from "@/features/admin/components/kit";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import type { AiCenter, AiSuggestion, AiSummary, Business, BusinessMember, BusinessReminder } from "@/lib/api/domains/businesses/types";
import { aiSummarizeAction, createReminderAction, decideSuggestionAction, setReminderDoneAction } from "../actions";
import { can, daysLeftLabel, suggestionKindLabel } from "../labels";
import { locationName } from "./BusinessBits";

export type AssistantTab = "suggestions" | "summaries" | "reminders";

export function AssistantScreen({ business: b, center, tab, members, today }: { business: Business; center: AiCenter; tab: AssistantTab; members: BusinessMember[]; today: string }) {
  const base = `/business/${b.slug}/assistant`;
  const pending = center.suggestions.filter((s) => s.status === "pending" && s.kind !== "tasks").length;
  const due = center.reminders.filter((r) => !r.done && r.dueOn <= today && r.memberId === b.viewer.memberId).length;
  return (
    <div className="space-y-6">
      <NavTabs
        label="Assistant"
        active={tab}
        scroll
        tabs={[
          { id: "suggestions", label: "Suggestions", href: base, count: pending || undefined },
          { id: "summaries", label: "Summaries and tasks", href: `${base}?tab=summaries` },
          { id: "reminders", label: "Reminders", href: `${base}?tab=reminders`, count: due || undefined },
        ]}
      />
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <SparklesIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        The assistant suggests; you decide. Nothing is added, sent or changed until you confirm it, and it follows the same rules as doing it yourself.
      </p>
      {tab === "summaries" ? <Summaries business={b} center={center} members={members} /> : tab === "reminders" ? <Reminders business={b} reminders={center.reminders} members={members} today={today} /> : <SuggestionList business={b} suggestions={center.suggestions.filter((s) => s.kind !== "tasks")} />}
    </div>
  );
}

// ---- Suggestions ------------------------------------------------------------------------------------------------------

function SuggestionList({ business: b, suggestions }: { business: Business; suggestions: AiSuggestion[] }) {
  const open = suggestions.filter((s) => s.status === "pending");
  const done = suggestions.filter((s) => s.status !== "pending");
  if (!suggestions.length)
    return (
      <EmptyState
        icon={SparklesIcon}
        title="No suggestions right now"
        description={can(b, "schedule.manage") ? "Your rota covers the next week and nothing is expiring or running low. Check back later, or summarise a conversation." : "Suggestions show here when there's something to act on. You can summarise a conversation any time."}
        action={<ButtonLink href={`/business/${b.slug}/assistant?tab=summaries`} variant="outline">Summarise a conversation</ButtonLink>}
      />
    );
  return (
    <div className="space-y-6">
      {open.length ? (
        <div className="space-y-3">
          {open.map((s) => (
            <SuggestionCard key={s.id} business={b} suggestion={s} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">You&rsquo;ve handled every suggestion.</p>
      )}
      {done.length ? (
        <SectionCard title="Handled">
          <ul className="divide-y">
            {done.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <Badge variant="outline" className="mr-2">{suggestionKindLabel[s.kind]}</Badge>
                  {s.title}
                </span>
                <span className="flex items-center gap-2 text-muted-foreground">
                  {s.status === "accepted" ? "Done" : "Not done"}
                  {s.decidedBy ? ` by ${s.decidedBy}` : ""}
                  {s.result ? <ButtonLink href={s.result.href} size="sm" variant="ghost">{s.result.label}</ButtonLink> : null}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </div>
  );
}

function SuggestionCard({ business: b, suggestion: s, editable }: { business: Business; suggestion: AiSuggestion; editable?: { members: BusinessMember[] } }) {
  const { run, errors } = useAdminWrite();
  const [state, setState] = useState<ConfirmationState>(s.status === "accepted" ? "confirmed" : s.status === "dismissed" ? "declined" : "pending");
  const [result, setResult] = useState(s.result);
  const [error, setError] = useState<string>();
  const [task, setTask] = useState({ title: s.task?.title ?? "", assigneeId: s.task?.assigneeId ?? "", dueOn: s.task?.dueOn ?? "" });
  const decide = async (decision: "accept" | "dismiss") => {
    setState("running");
    setError(undefined);
    const r = await run(() => decideSuggestionAction(b.id, s.id, decision, s.kind === "tasks" && editable ? { task: { title: task.title, assigneeId: task.assigneeId, dueOn: task.dueOn } } : undefined, s.version), {
      success: decision === "accept" ? "Done" : undefined,
      onProblem: (p) => {
        setError(p.detail ?? p.title);
        return p.status !== 422;
      },
    });
    if (r) {
      setResult(r.result);
      setState(decision === "accept" ? "confirmed" : "declined");
    } else setState("pending");
  };
  const confirmLabel = s.kind === "rota" ? "Add this shift" : s.kind === "tasks" ? "Create this task" : "Set this reminder";
  return (
    <Confirmation
      title={s.title}
      category={suggestionKindLabel[s.kind]}
      state={state}
      confirmLabel={confirmLabel}
      doneText={s.kind === "rota" ? "shift added to the rota" : s.kind === "tasks" ? "task created" : "reminder set"}
      result={result}
      error={error}
      onConfirm={() => decide("accept")}
      onDecline={() => decide("dismiss")}
    >
      <p className="text-sm text-muted-foreground">{s.why}</p>
      {s.shift ? (
        <p className="flex items-center gap-2 text-sm">
          <CalendarClockIcon aria-hidden className="size-4 text-muted-foreground" />
          {s.shift.memberName} · {locationName(b, s.shift.locationId)} · {fmtDate(s.shift.date, "weekday")} {s.shift.startTime}–{s.shift.endTime}
        </p>
      ) : null}
      {s.reminder ? (
        <p className="flex items-center gap-2 text-sm">
          <BellIcon aria-hidden className="size-4 text-muted-foreground" />
          For {s.reminder.memberName}, due {fmtDate(s.reminder.dueOn, "dayMonth")}: {s.reminder.text}
        </p>
      ) : null}
      {s.task && editable && state === "pending" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <TextInput id={`ts-${s.id}`} label="Task" value={task.title} onChange={(title) => setTask({ ...task, title })} error={errors.title} maxLength={120} />
          </div>
          <SelectInput id={`ta-${s.id}`} label="Assign to" value={task.assigneeId || "none"} onChange={(v) => setTask({ ...task, assigneeId: v === "none" ? "" : v })} options={[{ value: "none", label: "Nobody yet" }, ...editable.members.filter((m) => m.status === "active" && m.role !== "customer" && m.locationIds.includes(s.task!.locationId)).map((m) => ({ value: m.id, label: m.name }))]} error={errors.assigneeId} />
          <DateInput id={`td-${s.id}`} label="Due (optional)" value={task.dueOn} onChange={(dueOn) => setTask({ ...task, dueOn })} error={errors.dueOn} />
          <p className="self-end pb-2 text-sm text-muted-foreground">{locationName(b, s.task.locationId)}</p>
        </div>
      ) : s.task ? (
        <p className="text-sm">{s.task.assigneeName ? `For ${s.task.assigneeName}` : "Unassigned"}{s.task.dueOn ? `, due ${fmtDate(s.task.dueOn, "dayMonth")}` : ""}</p>
      ) : null}
    </Confirmation>
  );
}

// ---- Summaries and task extraction ---------------------------------------------------------------------------------------

function Summaries({ business: b, center, members }: { business: Business; center: AiCenter; members: BusinessMember[] }) {
  const { run } = useAdminWrite();
  const [threadId, setThreadId] = useState(center.threads[0]?.id ?? "");
  const [asked, setAsked] = useState<{ q: string; summary?: AiSummary; error?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");
  const ask = async (label: string, input: { threadId?: string; notes?: string }) => {
    setBusy(true);
    setAsked((xs) => [...xs, { q: label }]);
    let err: string | undefined;
    const r = await run(() => aiSummarizeAction(b.id, input), { refresh: false, onProblem: (p) => {
        err = p.detail ?? p.title;
        return true;
      } });
    setBusy(false);
    setAsked((xs) => xs.map((x, i) => (i === xs.length - 1 ? { ...x, summary: r ?? undefined, error: r ? undefined : (err ?? "That didn't work. Try again.") } : x)));
  };
  const threadTitle = (id: string) => center.threads.find((t) => t.id === id)?.title ?? "the conversation";
  return (
    <div className="space-y-6">
      <SectionCard title="Summarise a conversation">
        {center.threads.length ? (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-60 flex-1">
              <SelectInput id="as-thread" label="Conversation" value={threadId} onChange={setThreadId} options={center.threads.map((t) => ({ value: t.id, label: t.title }))} />
            </div>
            <Button disabled={busy || !threadId} onClick={() => ask(`Summarise ${threadTitle(threadId)} and pull out tasks`, { threadId })}>
              <SparklesIcon aria-hidden />
              Summarise
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Team messages are off for you, so only pasted notes can be summarised.</p>
        )}
        {center.threads.length ? (
          <div className="mt-3">
            <Suggestions items={center.threads.slice(0, 3).map((t) => `Summarise ${t.title}`)} disabled={busy} onPick={(text) => { const t = center.threads.find((x) => text.endsWith(x.title)); if (t) { setThreadId(t.id); void ask(`${text} and pull out tasks`, { threadId: t.id }); } }} />
          </div>
        ) : null}
      </SectionCard>
      <div className="flex flex-col gap-6" role="log" aria-live="polite" aria-label="Assistant answers">
        {asked.map((x, i) => (
          <div key={i} className="flex flex-col gap-4">
            <AiTurn from="user">{x.q.length > 200 ? `${x.q.slice(0, 200)}…` : x.q}</AiTurn>
            {x.summary ? (
              <AiTurn from="assistant" label="BusinessConnect AI" footer="Rule-based summary. Check it before acting on it.">
                <SummaryView business={b} summary={x.summary} members={members} />
              </AiTurn>
            ) : x.error ? (
              <AiTurn from="assistant" label="BusinessConnect AI">
                <p className="text-sm text-destructive" role="alert">{x.error}</p>
              </AiTurn>
            ) : (
              <Loader label="Summarising" />
            )}
          </div>
        ))}
      </div>
      <PromptInput
        label="Meeting notes to summarise"
        placeholder="Paste meeting notes, one point per line. “Name: what they said” lines are attributed."
        value={notes}
        onValueChange={setNotes}
        disabled={busy}
        onSubmit={(text) => {
          void ask(`Summarise these meeting notes:\n${text}`, { notes: text });
          setNotes("");
        }}
        footnote="Notes are summarised on the spot and not stored. Tasks are only created when you confirm each one."
      />
    </div>
  );
}

function SummaryView({ business: b, summary: s, members }: { business: Business; summary: AiSummary; members: BusinessMember[] }) {
  const block = (title: string, items: string[]) =>
    items.length ? (
      <div>
        <p className="font-medium">{title}</p>
        <ul className="mt-1 flex list-disc flex-col gap-1 pl-6 text-sm">
          {items.map((x, i) => (
            <li key={i}>{x}</li>
          ))}
        </ul>
      </div>
    ) : null;
  return (
    <div className="flex flex-col gap-4">
      <p className="font-heading font-semibold">{s.title}</p>
      {block("Key points", s.points)}
      {block("Decisions", s.decisions)}
      {block("Open questions", s.questions)}
      {s.tasks.length ? (
        <div className="space-y-3">
          <p className="flex items-center gap-2 font-medium">
            <ListChecksIcon aria-hidden className="size-4" />
            {s.tasks.length} possible task{s.tasks.length === 1 ? "" : "s"}. Check each one before creating it.
          </p>
          {s.tasks.map((t) => (
            <SuggestionCard key={t.id} business={b} suggestion={t} editable={{ members }} />
          ))}
        </div>
      ) : s.actions.length ? (
        block("Action points", s.actions)
      ) : (
        <p className="text-sm text-muted-foreground">No action points found.</p>
      )}
      {s.source.href ? (
        <ButtonLink href={s.source.href} variant="outline" size="sm" className="self-start">
          Open {s.source.label}
        </ButtonLink>
      ) : null}
    </div>
  );
}

// ---- Reminders -------------------------------------------------------------------------------------------------------

function Reminders({ business: b, reminders, members, today }: { business: Business; reminders: BusinessReminder[]; members: BusinessMember[]; today: string }) {
  const { run, pending, errors } = useAdminWrite();
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState(newKey);
  const [f, setF] = useState({ text: "", dueOn: today, memberId: b.viewer.memberId });
  const [busy, setBusy] = useState<string | null>(null);
  const people = can(b, "team.manage") ? members.filter((m) => m.status === "active" && m.role !== "customer") : members.filter((m) => m.id === b.viewer.memberId);
  const openOnes = reminders.filter((r) => !r.done);
  const done = reminders.filter((r) => r.done);
  const row = (r: BusinessReminder) => (
    <li key={r.id} className="flex items-start gap-3 py-3">
      <Checkbox
        id={`rm-${r.id}`}
        checked={r.done}
        disabled={pending && busy === r.id}
        onCheckedChange={async (v) => {
          setBusy(r.id);
          await run(() => setReminderDoneAction(b.id, r.id, v === true, r.version), { success: v ? "Marked done" : "Reopened" });
          setBusy(null);
        }}
        className="mt-1"
      />
      <label htmlFor={`rm-${r.id}`} className="min-w-0 flex-1">
        <span className={r.done ? "block text-muted-foreground line-through" : "block font-medium"}>{r.text}</span>
        <span className={!r.done && r.dueOn < today ? "block text-sm text-destructive" : "block text-sm text-muted-foreground"}>
          Due {fmtDate(r.dueOn, "dayMonth")} ({daysLeftLabel(Math.round((Date.parse(r.dueOn) - Date.parse(today)) / 86_400_000))})
          {r.memberId !== b.viewer.memberId ? ` · for ${r.memberName}` : ""} · from {r.createdBy}
        </span>
      </label>
      {r.fromAi ? <Badge variant="outline">Suggested</Badge> : null}
      {r.href ? <ButtonLink href={r.href} size="sm" variant="ghost">Open</ButtonLink> : null}
    </li>
  );
  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button onClick={() => setOpen(true)}>
          <BellIcon aria-hidden />
          Add reminder
        </Button>
      </div>
      {reminders.length ? (
        <>
          <SectionCard title="To do">{openOnes.length ? <ul className="divide-y">{openOnes.map(row)}</ul> : <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckIcon aria-hidden className="size-4" />All done.</p>}</SectionCard>
          {done.length ? <SectionCard title="Done"><ul className="divide-y">{done.map(row)}</ul></SectionCard> : null}
        </>
      ) : (
        <EmptyState icon={BellIcon} title="No reminders" description="Add one yourself, or accept a suggested reminder." />
      )}
      {open ? (
        <ResponsiveDialog
          open
          onOpenChange={setOpen}
          title="Add a reminder"
          footer={
            <SubmitButton
              pending={pending}
              onClick={async () => {
                const r = await run(() => createReminderAction(b.id, f, key), { success: "Reminder added" });
                if (r) {
                  setOpen(false);
                  setKey(newKey());
                  setF({ text: "", dueOn: today, memberId: b.viewer.memberId });
                }
              }}
            >
              Add reminder
            </SubmitButton>
          }
        >
          <div className="space-y-4">
            <TextInput id="rm-text" label="Remind about" value={f.text} onChange={(text) => setF({ ...f, text })} error={errors.text} maxLength={200} />
            <div className="grid gap-4 sm:grid-cols-2">
              <DateInput id="rm-due" label="Due" value={f.dueOn} onChange={(dueOn) => setF({ ...f, dueOn })} error={errors.dueOn} />
              {people.length > 1 ? <SelectInput id="rm-who" label="For" value={f.memberId} onChange={(memberId) => setF({ ...f, memberId })} options={people.map((m) => ({ value: m.id, label: m.id === b.viewer.memberId ? "Me" : m.name }))} error={errors.memberId} /> : null}
            </div>
          </div>
        </ResponsiveDialog>
      ) : null}
    </div>
  );
}
