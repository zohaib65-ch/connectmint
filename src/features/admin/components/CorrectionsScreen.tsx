"use client";

import { InboxIcon } from "lucide-react";
import { useState } from "react";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { Pager } from "@/components/shared/data/Pager";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Correction, CorrectionStatus, Page } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { TextArea, useAdminWrite } from "./kit";

export function CorrectionsScreen({ campId, base, timeZone, data, status }: { campId: string; base: string; timeZone: string; data: Page<Correction>; status: CorrectionStatus }) {
  const path = `${base}/admin/residents/corrections`;
  const { run, pending, online } = useAdminWrite();
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const raced = (p: { status: number }) => p.status === 409;

  return (
    <div className="space-y-4">
      <NavTabs
        label="Correction status"
        active={status}
        tabs={[
          { id: "open", label: "Open", href: path },
          { id: "approved", label: "Approved", href: `${path}?status=approved` },
          { id: "rejected", label: "Rejected", href: `${path}?status=rejected` },
        ]}
      />
      {data.items.length ? (
        <ul className="space-y-3">
          {data.items.map((c) => (
            <li key={c.id}>
              <Card>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-medium">
                      <HouseChip number={c.house} /> {c.fieldLabel}
                    </p>
                    <StatusBadge status={c.status === "open" ? "pending" : c.status} label={c.status === "open" ? "Open" : c.status === "approved" ? "Approved" : "Rejected"} size="sm" />
                  </div>
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-[13px] text-muted-foreground">Now</dt>
                      <dd>{c.current ?? "—"}</dd>
                    </div>
                    <div>
                      <dt className="text-[13px] text-muted-foreground">Requested</dt>
                      <dd className="font-medium">{c.requested ?? "—"}</dd>
                    </div>
                  </dl>
                  {c.note ? <p className="text-sm">“{c.note}”</p> : null}
                  <p className="text-[13px] text-muted-foreground">
                    {c.requestedBy.name} · <DateText value={c.createdAt} format="relative" timeZone={timeZone} />
                    {c.decidedBy ? ` · Decided by ${c.decidedBy}` : ""}
                    {c.reason ? ` · ${c.reason}` : ""}
                  </p>
                  {c.concernsChild && c.status === "open" ? (
                    <p className="text-[13px] text-muted-foreground">This is about a child. Only the guardians can change children’s details; reject it with a note if it needs their action.</p>
                  ) : null}
                  {c.status === "open" ? (
                    <div className="flex flex-wrap gap-2">
                      {!c.concernsChild ? (
                        <ConfirmDialog
                          trigger={<Button size="sm" disabled={!online || pending}>Approve and apply</Button>}
                          title="Apply this correction?"
                          description={`${c.fieldLabel} changes to “${c.requested ?? ""}”. The resident is told.`}
                          confirmLabel="Approve"
                          onConfirm={async () => !!(await run(() => adminAction("approveCorrection", campId, c.id, note.trim() || undefined, c.version), { success: "Correction applied", onProblem: (p) => { if (raced(p)) { void import("@/components/ui/toast").then(({ toast }) => toast.add({ title: "Already decided", description: "Another admin decided this request first.", type: "info" })); } return false; } }))}
                        >
                          <TextArea id={`note-${c.id}`} label="Note to the resident (optional)" value={note} onChange={setNote} />
                        </ConfirmDialog>
                      ) : null}
                      <ConfirmDialog
                        trigger={<Button size="sm" variant="outline" disabled={!online || pending}>Reject</Button>}
                        title="Reject this correction?"
                        description="The resident sees your reason."
                        confirmLabel="Reject"
                        tone="destructive"
                        onConfirm={async () => (reason.trim() ? !!(await run(() => adminAction("rejectCorrection", campId, c.id, reason.trim(), c.version), { success: "Correction rejected" })) : false)}
                      >
                        <TextArea id={`reason-${c.id}`} label="Reason" value={reason} onChange={setReason} />
                      </ConfirmDialog>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={InboxIcon} title={status === "open" ? "No open requests" : "Nothing here yet"} description={status === "open" ? "Residents ask for corrections from My household. They'll show up here." : "Decided requests appear here."} />
      )}
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} />
    </div>
  );
}
