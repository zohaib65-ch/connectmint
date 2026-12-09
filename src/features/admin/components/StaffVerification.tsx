"use client";

import { BadgeCheckIcon, FileTextIcon, ImageIcon } from "lucide-react";
import { useState } from "react";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { Pager } from "@/components/shared/data/Pager";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ListingStatus, Page, StaffListing } from "@/lib/api/domains/admin/types";
import { adminAction } from "../actions";
import { TextArea, useAdminWrite } from "./kit";

const badge = { pending: { s: "awaiting_verification", l: "Waiting" }, verified: { s: "verified", l: "Verified" }, rejected: { s: "rejected", l: "Rejected" }, suspended: { s: "revoked", l: "Suspended" } } as const;

/** ADM-16: verify household staff listings before they appear in the staff directory. */
export function StaffVerification({ campId, base, timeZone, data, status }: { campId: string; base: string; timeZone: string; data: Page<StaffListing>; status: ListingStatus }) {
  const path = `${base}/admin/staff-verification`;
  const { run, pending, online } = useAdminWrite();
  const [text, setText] = useState("");
  const decide = (l: StaffListing, decision: "verify" | "reject" | "suspend" | "reinstate", label: string) =>
    run(() => adminAction("decideStaffListing", campId, l.id, decision, decision === "reject" || decision === "suspend" ? { reason: text.trim() } : { note: text.trim() || undefined }, l.version), { success: `${l.name}: ${label.toLowerCase()}` });
  return (
    <div className="space-y-4">
      <NavTabs
        label="Listing status"
        active={status}
        tabs={(["pending", "verified", "rejected", "suspended"] as const).map((s) => ({ id: s, label: badge[s].l, href: s === "pending" ? path : `${path}?status=${s}` }))}
      />
      {data.items.length ? (
        <ul className="space-y-3">
          {data.items.map((l) => (
            <li key={l.id}>
              <Card>
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-medium">{l.name}</p>
                    <StatusBadge status={badge[l.status].s} label={badge[l.status].l} size="sm" />
                  </div>
                  <MetaList
                    items={[
                      { label: "Services", value: l.services.join(", ") },
                      { label: "Languages", value: l.languages.join(", ") },
                      { label: "Availability", value: l.availability },
                      { label: "Experience", value: l.experience },
                      { label: "Submitted", value: <><DateText value={l.submittedAt} format="dateLong" timeZone={timeZone} />{l.submittedBy ? ` by ${l.submittedBy}` : ""}</> },
                    ]}
                  />
                  <ul className="flex flex-wrap gap-2">
                    {l.documents.map((d) => (
                      <li key={d.id}>
                        <a href={d.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-control border px-3 text-sm hover:bg-muted">
                          {d.kind === "pdf" ? <FileTextIcon aria-hidden className="size-4" /> : <ImageIcon aria-hidden className="size-4" />}
                          {d.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                  {l.history.length ? (
                    <p className="text-[13px] text-muted-foreground">
                      Last: {l.history[0]!.action} by {l.history[0]!.by}
                      {l.history[0]!.reason ? ` · ${l.history[0]!.reason}` : ""}
                    </p>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    {l.status === "pending" ? (
                      <>
                        <ConfirmDialog trigger={<Button size="sm" disabled={!online || pending}>Verify</Button>} title={`Verify ${l.name}?`} description="Their listing appears in the staff directory for residents." confirmLabel="Verify" onConfirm={async () => !!(await decide(l, "verify", "Verified"))}>
                          <TextArea id={`n-${l.id}`} label="Note (optional)" value={text} onChange={setText} />
                        </ConfirmDialog>
                        <ConfirmDialog trigger={<Button size="sm" variant="outline" disabled={!online || pending}>Reject</Button>} title={`Reject ${l.name}?`} description="The submitter sees your reason." confirmLabel="Reject" tone="destructive" onConfirm={async () => (text.trim() ? !!(await decide(l, "reject", "Rejected")) : false)}>
                          <TextArea id={`r-${l.id}`} label="Reason" value={text} onChange={setText} />
                        </ConfirmDialog>
                      </>
                    ) : null}
                    {l.status === "verified" ? (
                      <ConfirmDialog trigger={<Button size="sm" variant="outline" disabled={!online || pending}>Suspend</Button>} title={`Suspend ${l.name}?`} description="The listing is hidden from the staff directory until you reinstate it." confirmLabel="Suspend" tone="destructive" onConfirm={async () => (text.trim() ? !!(await decide(l, "suspend", "Suspended")) : false)}>
                        <TextArea id={`s-${l.id}`} label="Reason" value={text} onChange={setText} />
                      </ConfirmDialog>
                    ) : null}
                    {l.status === "suspended" ? (
                      <Button size="sm" variant="outline" disabled={!online || pending} onClick={() => decide(l, "reinstate", "Reinstated")}>
                        Reinstate
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={BadgeCheckIcon} title={status === "pending" ? "Nothing to verify" : "No listings here"} description={status === "pending" ? "New staff listings wait here until you verify them." : "Listings you decide appear here."} />
      )}
      <Pager page={data.page} pageSize={data.pageSize} total={data.total} />
    </div>
  );
}
