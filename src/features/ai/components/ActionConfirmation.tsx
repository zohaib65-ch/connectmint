"use client";

// One proposed action: category badge, what happens, and the confirm / decline buttons. Confirming calls the server,
// which runs the action with the person's own permissions; the button shows a Spinner until it answers.
// Emergency alerts ask once more in a ConfirmDialog.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Confirmation, type ConfirmationState } from "@/components/shared/ai/Confirmation";
import { MetaList } from "@/components/shared/display/MetaList";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { toast } from "@/components/ui/toast";
import type { AiAction } from "@/lib/api/domains/ai/types";
import { confirmAiAction, declineAiAction } from "../actions";
import { newKey } from "../hooks/use-agent-stream";
import { actionErrorText, AI_OFFLINE, categoryLabels } from "../labels";

export function ActionConfirmation({
  action,
  campId,
  base,
  locale,
  online,
  onChange,
}: {
  action: AiAction;
  campId: string;
  base: string;
  locale: string;
  online: boolean;
  onChange: (a: AiAction) => void;
}) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [key] = useState(newKey);
  const [error, setError] = useState<string | null>(action.error ? action.error.detail : null);
  const [asking, setAsking] = useState(false);
  const emergency = action.category === "emergency_alert";

  const confirm = async () => {
    setRunning(true);
    const r = await confirmAiAction({ campId, actionId: action.id, key }).catch(() => null);
    setRunning(false);
    if (r?.ok) {
      setError(null);
      onChange(r.data);
      toast.add({ title: action.doneLabel, type: "success" });
      return true;
    }
    const problem = r && !r.ok ? r.problem : { status: 0, code: "network", title: "Network error" };
    const text = actionErrorText(problem);
    setError(text);
    if (problem.code === "delegation_revoked") router.refresh();
    if (problem.status === 403 || problem.status === 409)
      onChange({
        ...action,
        status: problem.code === "action_expired" ? "expired" : "failed",
        error: { code: problem.code, detail: text },
      });
    return true;
  };

  const decline = async () => {
    setRunning(true);
    const r = await declineAiAction({ campId, actionId: action.id }).catch(() => null);
    setRunning(false);
    if (r?.ok) onChange(r.data);
    else if (r && !r.ok && r.problem.code === "action_expired") onChange({ ...action, status: "expired" });
    else setError("We couldn't record that. Try again.");
  };

  const state: ConfirmationState = running ? "running" : action.status;
  return (
    <>
      <Confirmation
        title={action.title}
        category={categoryLabels[action.category]}
        tone={emergency ? "destructive" : "default"}
        state={state}
        confirmLabel={action.confirmLabel}
        doneText={action.doneLabel}
        result={action.result ? { href: `${base}${action.result.href}`, label: action.result.label } : undefined}
        error={error ?? undefined}
        disabled={!online}
        disabledReason={!online ? AI_OFFLINE : undefined}
        onConfirm={() => (emergency ? setAsking(true) : void confirm())}
        onDecline={() => void decline()}
      >
        <MetaList
          items={action.details.map((d) => ({ label: d.label, value: d.money ? <MoneyText value={d.money} locale={locale} /> : d.value }))}
        />
        {action.shares ? (
          <div className="rounded-control bg-attention-soft p-3 text-sm">
            <p className="font-medium">This shares private information with {action.shares.with}:</p>
            <ul className="mt-1 list-disc pl-5">
              {action.shares.what.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </Confirmation>
      {emergency ? (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={`Post emergency notice to ${action.audience ?? "this audience"}?`}
          description={`Everyone on ${action.audience ?? "this audience"} gets an urgent alert now.`}
          confirmLabel={action.confirmLabel}
          tone="destructive"
          onConfirm={confirm}
        />
      ) : null}
    </>
  );
}
