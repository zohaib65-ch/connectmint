"use client";

// M3 Batch 3 Advanced Household Assistant (hc.ai), built from the AI Elements: Conversation, AiTurn, Suggestions,
// PromptInput and Confirmation. It reads tasks, staff schedules, the pantry and maintenance, and proposes checklists,
// reminders and shopping. Each proposal does nothing until a person confirms it. It never hires, dismisses or changes a
// staff member's schedule: those requests come back as a refusal with a link to do it yourself. Mock and rule-based
// until the backend brings the real model.

import { BellIcon, ListChecksIcon, ShoppingCartIcon, SparklesIcon } from "lucide-react";
import { useState } from "react";
import { AiTurn, Conversation, Loader, Suggestions } from "@/components/shared/ai/elements";
import { Confirmation, type ConfirmationState } from "@/components/shared/ai/Confirmation";
import { PromptInput } from "@/components/shared/ai/PromptInput";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { newKey } from "@/features/home-connect/components/HcClient";
import { fmtDate } from "@/features/home-connect/labels";
import { useOnline } from "@/hooks/use-online";
import type { AssistantContext, AssistantProposal, AssistantReply } from "@/lib/api/domains/household-ops/types";
import { applyAssistantProposalAction, askAssistantAction, setReminderDoneAction } from "../actions";
import { problemText, useAdminWrite } from "@/features/admin/components/kit";

type Ctx = { householdId: string; name: string };
type Decision = { state: ConfirmationState; doneText?: string; href?: string; error?: string };

const kindMeta = {
  checklist: { category: "Checklist", icon: ListChecksIcon, confirm: "Add checklist", link: "Open checklists" },
  reminder: { category: "Reminder", icon: BellIcon, confirm: "Set reminder", link: "" },
  shopping: { category: "Shopping", icon: ShoppingCartIcon, confirm: "Add to groceries", link: "Open groceries" },
} as const;

export function AssistantScreen({ ctx, context }: { ctx: Ctx; context: AssistantContext }) {
  const online = useOnline();
  const [turns, setTurns] = useState<AssistantReply[]>([]);
  const [asking, setAsking] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [draft, setDraft] = useState("");

  const ask = async (text: string) => {
    const prompt = text.trim();
    if (!prompt || asking) return;
    setAsking(prompt);
    setDraft("");
    try {
      const r = await askAssistantAction(ctx.householdId, prompt, newKey());
      if (r.ok) setTurns((t) => [...t, r.data]);
      else {
        toast.add({ title: "The assistant couldn’t answer", description: problemText(r.problem), type: "error" });
        setDraft(prompt);
      }
    } catch {
      toast.add({ title: "You’re offline or the server didn’t answer.", description: "Try again.", type: "error" });
      setDraft(prompt);
    } finally {
      setAsking(null);
    }
  };

  const confirm = async (p: AssistantProposal) => {
    setDecisions((d) => ({ ...d, [p.id]: { state: "running" } }));
    try {
      const r = await applyAssistantProposalAction(ctx.householdId, p, newKey());
      setDecisions((d) => ({ ...d, [p.id]: r.ok ? { state: "confirmed", doneText: r.data.result, href: r.data.href } : { state: r.problem.status === 404 ? "expired" : "pending", error: problemText(r.problem) } }));
    } catch {
      setDecisions((d) => ({ ...d, [p.id]: { state: "pending", error: "You’re offline or the server didn’t answer. Try again." } }));
    }
  };

  const busy = asking !== null;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex min-h-[32rem] flex-col overflow-hidden rounded-card border bg-background">
        {!online ? <OfflineBanner message="You’re offline. The assistant needs a connection." /> : null}
        <Conversation label="Household Assistant conversation" scrollKey={`${turns.length}-${asking ?? ""}-${Object.keys(decisions).length}`}>
          {turns.length === 0 && !asking ? (
            <EmptyState
              icon={SparklesIcon}
              title="Ask about your household"
              description={`I look at ${context.basedOn.tasksToday} tasks today, ${context.basedOn.staffOnDuty} staff on duty, ${context.basedOn.lowItems} low pantry items and ${context.basedOn.maintenanceDue} maintenance jobs due. I suggest checklists, reminders and shopping, and you confirm each one.`}
              className="border-0"
            />
          ) : null}
          {turns.map((t) => (
            <div key={t.id} className="flex flex-col gap-6">
              <AiTurn from="user">{t.prompt}</AiTurn>
              <AiTurn from="assistant" label="Household Assistant">
                <p>{t.text}</p>
                {t.refusal ? (
                  <div className="flex flex-wrap items-center gap-3 rounded-card border border-dashed p-3 text-sm">
                    <span className="font-medium">{t.refusal.reason}</span>
                    <ButtonLink href={t.refusal.href} variant="outline" size="sm">
                      {t.refusal.label}
                    </ButtonLink>
                  </div>
                ) : null}
                {t.proposals.map((p) => {
                  const meta = kindMeta[p.kind];
                  const d = decisions[p.id] ?? { state: "pending" as const };
                  return (
                    <Confirmation
                      key={p.id}
                      title={p.title}
                      category={meta.category}
                      state={d.state}
                      confirmLabel={meta.confirm}
                      doneText={d.doneText}
                      result={d.href && meta.link ? { href: d.href, label: meta.link } : undefined}
                      error={d.error}
                      disabled={!online}
                      disabledReason="Confirming needs a connection."
                      onConfirm={() => void confirm(p)}
                      onDecline={() => setDecisions((x) => ({ ...x, [p.id]: { state: "declined" } }))}
                    >
                      <p className="text-sm text-muted-foreground">
                        {p.detail}
                        {p.kind === "reminder" && p.date ? ` Reminder on ${fmtDate(p.date, "long")}.` : ""}
                      </p>
                      {p.items.length ? (
                        <ul className="list-disc space-y-1 pl-5 text-sm">
                          {p.items.map((i) => (
                            <li key={i}>{i}</li>
                          ))}
                        </ul>
                      ) : null}
                    </Confirmation>
                  );
                })}
              </AiTurn>
            </div>
          ))}
          {asking ? (
            <div className="flex flex-col gap-6">
              <AiTurn from="user">{asking}</AiTurn>
              <Loader label="The Household Assistant is thinking" />
            </div>
          ) : null}
        </Conversation>
        <div className="grid gap-3 border-t bg-card p-3">
          {turns.length === 0 ? <Suggestions items={context.suggestions} onPick={(s) => void ask(s)} disabled={!online || busy} /> : null}
          <PromptInput
            label="Ask the Household Assistant"
            placeholder="For example, we have guests on Saturday"
            value={draft}
            onValueChange={setDraft}
            onSubmit={(t) => void ask(t)}
            disabled={!online || busy}
            disabledReason={!online ? "You’re offline." : undefined}
            footnote="Suggestions only. Nothing changes until you confirm it. The assistant never hires staff or changes their schedules."
          />
        </div>
      </div>
      <Reminders ctx={ctx} context={context} />
    </div>
  );
}

function Reminders({ ctx, context }: { ctx: Ctx; context: AssistantContext }) {
  const { run, pending, online } = useAdminWrite();
  const open = context.reminders.filter((r) => !r.done);
  const done = context.reminders.filter((r) => r.done).slice(0, 5);
  return (
    <SectionCard title="Reminders">
      {context.reminders.length ? (
        <ul className="grid gap-3">
          {[...open, ...done].map((r) => (
            <li key={r.id} className="flex items-start gap-3">
              <Checkbox
                id={`rem-${r.id}`}
                className="mt-0.5"
                checked={r.done}
                disabled={!online || pending}
                onCheckedChange={(v) => void run(() => setReminderDoneAction(ctx.householdId, r.id, v === true, r.version), { success: v === true ? "Reminder done" : "Reminder reopened" })}
              />
              <Label htmlFor={`rem-${r.id}`} className="grid gap-0.5 font-normal">
                <span className={r.done ? "text-muted-foreground line-through" : "font-medium"}>{r.title}</span>
                <span className="text-xs text-muted-foreground">
                  {fmtDate(r.date, "long")} · set by {r.by}
                </span>
              </Label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Reminders you confirm show here.</p>
      )}
    </SectionCard>
  );
}
