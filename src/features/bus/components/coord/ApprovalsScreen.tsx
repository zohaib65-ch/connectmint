"use client";

// BUS-15 Approval queue: pending and decided requests (join, leave, late enrollment, change, swap, release,
// exception, roster adjustment). The detail shows before and after, impact and anything blocking approval. Approve or
// deny with a reason; every approved change makes a new roster version and posts it to the bus channel.

import { InboxIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { Pager } from "@/components/shared/data/Pager";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useOnline } from "@/hooks/use-online";
import type { Approval, ApprovalDetail, ApprovalType, ReasonCode } from "@/lib/api/domains/bus/types";
import { formatInZone } from "@/lib/format/date";
import { decideApprovalAction } from "../../actions";
import { approvalStateBadge, approvalTypeLabel, problemText } from "../../labels";
import { newKey, PlainSelect, useBusAction } from "../BusClient";

type Ctx = { campId: string; timeZone: string };
type Query = { status: "pending" | "decided"; type?: ApprovalType; page: number };

export function ApprovalsScreen({ ctx, list, codes, detail, query, selected }: { ctx: Ctx; list: { items: Approval[]; total: number }; codes: ReasonCode[]; detail: ApprovalDetail | null; query: Query; selected?: string }) {
  const online = useOnline();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const href = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) if (v) q.set(k, v); else q.delete(k);
    const s = q.toString();
    return s ? `${pathname}?${s}` : pathname;
  };
  const types = Object.keys(approvalTypeLabel) as ApprovalType[];

  return (
    <div className="grid gap-4">
      {!online ? <OfflineBanner message="You're offline. Decisions need a connection." /> : null}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <NavTabs
          label="Queue"
          tabs={[
            { id: "pending", label: "Pending", href: href({ status: undefined, id: undefined, page: undefined }) },
            { id: "decided", label: "Decided", href: href({ status: "decided", id: undefined, page: undefined }) },
          ]}
          active={query.status}
        />
        <div className="w-52">
          <PlainSelect id="ap-type" label="Type" value={query.type ?? "all"} onChange={(v) => router.push(href({ type: v === "all" ? undefined : v, id: undefined, page: undefined }))} options={[{ value: "all", label: "All types" }, ...types.map((t) => ({ value: t, label: approvalTypeLabel[t] }))]} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className={selected ? "hidden lg:block" : ""}>
          {list.items.length ? (
            <>
              <ul className="grid gap-2" aria-label={query.status === "pending" ? "Pending requests" : "Decided requests"}>
                {list.items.map((a) => (
                  <li key={a.id}>
                    <ButtonLink
                      href={href({ id: a.id })}
                      variant="outline"
                      aria-current={a.id === selected ? "true" : undefined}
                      className={`h-auto w-full flex-col items-start gap-1 whitespace-normal p-3 text-start ${a.id === selected ? "border-primary bg-muted" : ""}`}
                    >
                      <span className="flex w-full flex-wrap items-center justify-between gap-2">
                        <span className="font-medium">{approvalTypeLabel[a.type]}</span>
                        <StatusBadge {...(approvalStateBadge[a.state] ?? approvalStateBadge.pending!)} size="sm" />
                      </span>
                      <span className="text-sm font-normal">{a.summary}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {a.requester.name}
                        {a.requester.houseNumber ? ` · House ${a.requester.houseNumber}` : ""} · {formatInZone(a.submittedAt, "datetime", ctx.timeZone)}
                      </span>
                    </ButtonLink>
                  </li>
                ))}
              </ul>
              <Pager page={query.page} pageSize={10} total={list.total} />
            </>
          ) : (
            <EmptyState icon={InboxIcon} title={query.status === "pending" ? "Nothing waiting" : "No decisions yet"} description={query.type ? "Try another type." : query.status === "pending" ? "New requests from families and volunteers appear here." : "Approved and denied requests appear here."} />
          )}
        </div>

        <div className={selected ? "" : "hidden lg:block"}>
          {selected ? (
            detail ? (
              <Detail key={`${detail.id}-${detail.version}`} ctx={ctx} a={detail} codes={codes} back={href({ id: undefined })} />
            ) : (
              <EmptyState icon={InboxIcon} title="Request not found" description="It may have been decided or withdrawn." action={<ButtonLink href={href({ id: undefined })} variant="outline">Back to the queue</ButtonLink>} />
            )
          ) : (
            <EmptyState icon={InboxIcon} title="Choose a request" description="Pick a request on the left to see the details." />
          )}
        </div>
      </div>
    </div>
  );
}

function Detail({ ctx, a, codes, back }: { ctx: Ctx; a: ApprovalDetail; codes: ReasonCode[]; back: string }) {
  const { exec, busy } = useBusAction();
  const router = useRouter();
  const [mode, setMode] = useState<"approve" | "deny" | null>(null);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const open = a.state === "pending" || a.state === "awaiting_replacement";

  const decide = async () => {
    if (!mode) return;
    setError(null);
    if (mode === "deny" && !code && !note.trim()) return setError("Give a reason so the requester knows why.");
    const r = await exec("dec", () => decideApprovalAction({ campId: ctx.campId, approvalId: a.id, decision: mode, reasonCode: code || undefined, note: note.trim() || undefined, version: a.version, key: newKey() }), {
      success: mode === "approve" ? "Approved. The roster is updated and posted to the bus channel." : "Denied. The requester has been told.",
      refresh: false,
      onProblem: (p) => (setError(problemText(p)), true),
    });
    if (r.ok) router.push(back);
  };

  return (
    <SectionCard
      title={`${approvalTypeLabel[a.type]} request`}
      action={
        <ButtonLink href={back} variant="ghost" size="sm" className="min-h-11 lg:hidden">
          Back
        </ButtonLink>
      }
    >
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge {...(approvalStateBadge[a.state] ?? approvalStateBadge.pending!)} />
          <span className="text-sm text-muted-foreground">
            {a.requester.name}
            {a.requester.houseNumber ? ` · House ${a.requester.houseNumber}` : ""} · {formatInZone(a.submittedAt, "datetime", ctx.timeZone)}
          </span>
        </div>
        <p>{a.summary}</p>

        {a.before.length || a.after.length ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {(["before", "after"] as const).map((k) => (
              <div key={k} className="rounded-md border p-3">
                <h3 className="mb-2 text-sm font-semibold">{k === "before" ? "Now" : "After"}</h3>
                {a[k].length ? (
                  <dl className="grid gap-1 text-sm">
                    {a[k].map((r) => (
                      <div key={r.label} className="flex justify-between gap-2">
                        <dt className="text-muted-foreground">{r.label}</dt>
                        <dd className="text-end font-medium">{r.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="text-sm text-muted-foreground">Nothing</p>
                )}
              </div>
            ))}
          </div>
        ) : null}

        {a.impact.length ? (
          <div>
            <h3 className="mb-1 text-sm font-semibold">Impact</h3>
            <ul className="list-disc ps-5 text-sm">
              {a.impact.map((i) => <li key={i}>{i}</li>)}
            </ul>
          </div>
        ) : null}

        {a.blocked ? (
          <Alert variant="destructive">
            <AlertTitle>Can’t approve yet</AlertTitle>
            <AlertDescription>{a.blocked.reason}</AlertDescription>
          </Alert>
        ) : null}

        {a.documents.length ? (
          <div>
            <h3 className="mb-1 text-sm font-semibold">Documents</h3>
            <ul className="flex flex-wrap gap-2">
              {a.documents.map((d) => (
                <li key={d.id}>
                  <ButtonLink href={d.url} variant="outline" size="sm" className="min-h-11" target="_blank" rel="noopener">
                    {d.name}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {a.decisionNote || a.decidedBy ? (
          <p className="text-sm text-muted-foreground">
            {a.state === "approved" ? "Approved" : "Denied"} by {a.decidedBy}
            {a.decidedAt ? ` · ${formatInZone(a.decidedAt, "datetime", ctx.timeZone)}` : ""}
            {a.decisionNote ? `: ${a.decisionNote}` : ""}
          </p>
        ) : null}

        {open ? (
          mode ? (
            <div className="grid gap-3 rounded-md border p-3">
              <h3 className="font-semibold">{mode === "approve" ? "Approve" : "Deny"} this request</h3>
              {codes.length ? <PlainSelect id="dec-code" label={mode === "deny" ? "Reason" : "Reason (optional)"} value={code} onChange={setCode} options={codes.map((c) => ({ value: c.id, label: c.name }))} placeholder="Choose a reason" /> : null}
              <div className="grid gap-1.5">
                <Label htmlFor="dec-note">Note to the requester {mode === "deny" && !codes.length ? "" : "(optional)"}</Label>
                <Textarea placeholder="Explain your decision" id="dec-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
              </div>
              {error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button className="min-h-11" variant={mode === "deny" ? "destructive" : "default"} disabled={busy === "dec"} onClick={() => void decide()}>
                  {mode === "approve" ? "Approve" : "Deny"}
                </Button>
                <Button variant="outline" className="min-h-11" onClick={() => { setMode(null); setError(null); }}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button className="min-h-11" disabled={Boolean(a.blocked)} onClick={() => setMode("approve")}>
                Approve
              </Button>
              <Button variant="outline" className="min-h-11" onClick={() => setMode("deny")}>
                Deny
              </Button>
            </div>
          )
        ) : null}

        {a.history.length ? (
          <details>
            <summary className="cursor-pointer text-sm font-medium">History</summary>
            <ol className="mt-2 grid gap-1 text-sm">
              {a.history.map((h) => (
                <li key={h.id}>
                  {formatInZone(h.at, "datetime", ctx.timeZone)} · {h.actor}: {h.action}
                </li>
              ))}
            </ol>
          </details>
        ) : null}
      </div>
    </SectionCard>
  );
}
