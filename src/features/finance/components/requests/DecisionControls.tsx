"use client";

// DecisionPanel for FIN-03: Approve, Reject and Request changes for current-step approvers (from allowedActions,
// with blockedActions shown disabled with the reason), and the submitter's Edit, Submit/Resubmit and Withdraw.
// Never optimistic: every action waits for the server, then the page refetches.

import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronUpIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { TextareaField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnline } from "@/hooks/use-online";
import type { Decision, FinanceRequest, RequestAction } from "@/lib/api/domains/finance/types";
import type { Problem } from "@/lib/api/problem";
import { decideRequestAction, submitRequestAction, withdrawRequestAction, type ActionResult } from "../../actions";
import { BPaymentDialog, newKey } from "../BClient";

export type DetailAlert = { tone: "danger" | "attention"; text: string } | null;

/** 409/412/403 answers → the alert copy FIN-03 specifies; the caller refetches. */
export function alertFor(p: Problem): DetailAlert {
  if (p.code === "already_decided")
    return { tone: "attention", text: `${p.detail ?? "Someone else decided this request."} The page now shows the latest status.` };
  if (p.status === 412)
    return { tone: "attention", text: "This request changed while you were reviewing it. Check the latest details, then decide." };
  if (p.code === "forbidden") return { tone: "danger", text: "You can no longer decide on this request." };
  return { tone: "danger", text: p.detail ?? "Something went wrong. Try again." };
}

const decisionSchema = (decision: Decision) =>
  z.object({
    comment:
      decision === "approve"
        ? z.string().trim().max(1000, "Keep the comment under 1,000 characters.")
        : z
            .string()
            .trim()
            .min(
              5,
              decision === "reject"
                ? "Say why you're rejecting this request so the submitter knows what to do next."
                : "Describe the changes you need so the submitter can fix them.",
            )
            .max(1000, "Keep the comment under 1,000 characters."),
  });

const copy: Record<Decision, { title: (ref: string) => string; label: string; field: string; submit: string; toast: string }> = {
  approve: { title: (r) => `Approve ${r}?`, label: "Approve", field: "Comment (optional)", submit: "Approve", toast: "Request approved" },
  reject: { title: (r) => `Reject ${r}?`, label: "Reject", field: "Rejection reason", submit: "Reject request", toast: "Request rejected" },
  request_changes: {
    title: (r) => `Request changes to ${r}?`,
    label: "Request changes",
    field: "Changes needed",
    submit: "Request changes",
    toast: "Changes requested",
  },
};

function DecisionDialog({
  campId,
  request,
  decision,
  onClose,
  onProblem,
}: {
  campId: string;
  request: FinanceRequest;
  decision: Decision;
  onClose: () => void;
  onProblem: (p: Problem) => void;
}) {
  const router = useRouter();
  const formId = useId();
  const [key] = useState(newKey);
  const form = useForm<{ comment: string }>({ resolver: zodResolver(decisionSchema(decision)), defaultValues: { comment: "" } });
  const c = copy[decision];
  const submit = form.handleSubmit(async (v) => {
    const res: ActionResult<unknown> = await decideRequestAction(
      campId,
      request.id,
      { decision, ...(v.comment ? { comment: v.comment } : {}) },
      request.version,
      key,
    );
    if (res.ok) {
      toast.add({ title: c.toast, type: "success" });
      onClose();
      router.refresh();
      return;
    }
    if (res.problem.status === 422 && res.problem.errors?.length) {
      form.setError("comment", { type: "server", message: res.problem.errors[0]!.message });
      return;
    }
    onClose();
    onProblem(res.problem);
    router.refresh();
  });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !form.formState.isSubmitting && onClose()}
      title={c.title(request.reference)}
      description={decision === "request_changes" ? "The request goes back to the submitter with status Changes requested." : undefined}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={form.formState.isSubmitting}>
            Cancel
          </Button>
          <SubmitButton
            form={formId}
            className="h-11"
            pending={form.formState.isSubmitting}
            variant={decision === "reject" ? "destructive" : "default"}
          >
            {c.submit}
          </SubmitButton>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="space-y-4">
        {decision === "approve" ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Amount</dt>
            <dd>
              <MoneyText value={request.amount} emphasis />
            </dd>
            <dt className="text-muted-foreground">Budget line</dt>
            <dd>{request.allocation.name}</dd>
            {request.impact ? (
              <>
                <dt className="text-muted-foreground">Available after approval</dt>
                <dd>
                  <MoneyText value={request.impact.availableAfter} />
                </dd>
              </>
            ) : null}
          </dl>
        ) : null}
        <TextareaField name="comment" control={form.control} label={c.field} />
      </form>
    </ResponsiveDialog>
  );
}

function Blocked({ label, reason, primary }: { label: string; reason: string; primary?: boolean }) {
  return (
    <span className="flex flex-col gap-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <span
              tabIndex={0}
              className="inline-flex w-full rounded-control focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            />
          }
        >
          <Button className="h-11 w-full" variant={primary ? "default" : "outline"} disabled>
            {label}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{reason}</TooltipContent>
      </Tooltip>
      <span className="text-[13px] text-muted-foreground">{reason}</span>
    </span>
  );
}

export function useRequestActions({
  campId,
  base,
  timeZone,
  request,
  onAlert,
}: {
  campId: string;
  base: string;
  timeZone: string;
  request: FinanceRequest;
  onAlert: (a: DetailAlert) => void;
}) {
  const router = useRouter();
  const online = useOnline();
  const [dialog, setDialog] = useState<Decision | "pay" | null>(null);
  const [pending, startTransition] = useTransition();
  const [submitKey] = useState(newKey);
  const [withdrawKey] = useState(newKey);
  const has = (a: RequestAction) => request.allowedActions.includes(a);
  const blocked = (a: RequestAction) => request.blockedActions.find((b) => b.action === a);
  const showDecisions = (["approve", "reject", "request_changes"] as const).some((a) => has(a) || blocked(a));
  const offline = !online;

  const fail = (p: Problem) => {
    onAlert(alertFor(p));
    router.refresh();
  };

  const submit = () =>
    startTransition(async () => {
      onAlert(null);
      const res = await submitRequestAction(campId, request.id, request.version, submitKey);
      if (res.ok) {
        toast.add({ title: request.status === "changes_requested" ? "Request resubmitted" : "Request submitted", type: "success" });
        router.refresh();
      } else fail(res.problem);
    });

  const withdraw = async () => {
    onAlert(null);
    const res = await withdrawRequestAction(campId, request.id, request.version, withdrawKey);
    if (res.ok) {
      toast.add({ title: "Request withdrawn", type: "success" });
      router.refresh();
      return true;
    }
    fail(res.problem);
    return true;
  };

  const decisionButton = (d: Decision, primary?: boolean) => {
    const b = blocked(d);
    if (b) return <Blocked key={d} label={copy[d].label} reason={b.reason} primary={primary} />;
    if (!has(d)) return null;
    return (
      <Button
        key={d}
        className="h-11 w-full"
        variant={primary ? "default" : d === "reject" ? "destructive" : "outline"}
        disabled={offline}
        onClick={() => {
          onAlert(null);
          setDialog(d);
        }}
      >
        {copy[d].label}
      </Button>
    );
  };

  const submitterButtons = (
    <>
      {has("edit") ? (
        <ButtonLink href={`${base}/finance/requests/new?edit=${request.id}`} variant="outline" className="h-11 w-full">
          Edit request
        </ButtonLink>
      ) : null}
      {has("submit") ? (
        <Button className="h-11 w-full" disabled={offline || pending} aria-busy={pending} onClick={submit}>
          {pending ? <Spinner aria-hidden /> : null}
          {request.status === "changes_requested" ? "Resubmit" : "Submit request"}
        </Button>
      ) : null}
      {has("withdraw") ? (
        <ConfirmDialog
          trigger={
            <Button variant="outline" className="h-11 w-full text-destructive" disabled={offline}>
              Withdraw request
            </Button>
          }
          title="Withdraw this request?"
          description="Approvers will no longer see it."
          confirmLabel="Withdraw request"
          tone="destructive"
          onConfirm={withdraw}
        />
      ) : blocked("withdraw") ? (
        <Blocked label="Withdraw request" reason={blocked("withdraw")!.reason} />
      ) : null}
      {has("record_payment") && request.expenseId ? (
        <Button className="h-11 w-full" disabled={offline} onClick={() => setDialog("pay")}>
          Record payment
        </Button>
      ) : blocked("record_payment") ? (
        <Blocked label="Record payment" reason={blocked("record_payment")!.reason} />
      ) : null}
    </>
  );

  const hasSubmitter =
    has("edit") || has("submit") || has("withdraw") || !!blocked("withdraw") || has("record_payment") || !!blocked("record_payment");

  /** Desktop side panel (and mobile in-flow for submitter actions). */
  const panel =
    showDecisions || hasSubmitter ? (
      <div className="flex flex-col gap-2">
        {showDecisions ? (
          <div className="hidden flex-col gap-2 lg:flex">
            {decisionButton("approve", true)}
            {decisionButton("request_changes")}
            {decisionButton("reject")}
          </div>
        ) : null}
        {submitterButtons}
        {offline ? <p className="text-[13px] text-muted-foreground">You&apos;re offline. Reconnect to continue.</p> : null}
      </div>
    ) : null;

  const more = (["reject", "request_changes"] as const).filter((d) => has(d));
  /** Mobile sticky bar above BottomNav: Approve primary; Reject and Request changes under "More decisions". */
  const mobileBar = showDecisions ? (
    <div className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-height,0px))] z-20 border-t bg-background/95 p-3 backdrop-blur lg:hidden">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">{decisionButton("approve", true) ?? decisionButton("request_changes", true)}</div>
        {more.length ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" className="h-11" disabled={offline} />}>
              More decisions
              <ChevronUpIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {more.map((d) => (
                <DropdownMenuItem
                  key={d}
                  className="min-h-11"
                  onClick={() => {
                    onAlert(null);
                    setDialog(d);
                  }}
                >
                  {copy[d].label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    </div>
  ) : null;

  const element =
    dialog === "pay" && request.expenseId ? (
      <BPaymentDialog
        campId={campId}
        expenseId={request.expenseId}
        timeZone={timeZone}
        reference={request.reference}
        onClose={() => setDialog(null)}
      />
    ) : dialog && dialog !== "pay" ? (
      <DecisionDialog campId={campId} request={request} decision={dialog} onClose={() => setDialog(null)} onProblem={fail} />
    ) : null;

  return { panel, mobileBar, element };
}
