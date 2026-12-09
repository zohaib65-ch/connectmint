"use client";

import { MailIcon, QrCodeIcon } from "lucide-react";
import { useState } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { QrCodeCard } from "@/components/shared/media/QrCodeCard";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AssignableRole, EnrollmentCode, Invitation, Page } from "@/lib/api/domains/admin/types";
import type { RoleKey } from "@/lib/api/types";
import { roleLabels } from "@/lib/permissions/keys";
import { adminAction } from "../actions";
import { FilterSelect, SelectInput, TextArea, TextInput, Toolbar, useAdminWrite, useParamNav, DateInput } from "./kit";

const invStatus = { pending: "pending", accepted: "approved", expired: "expired", revoked: "revoked" } as const;
const codeStatus = { active: "open", exhausted: "full", expired: "expired", revoked: "revoked" } as const;
const label = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function InvitationsScreen({
  campId,
  base,
  timeZone,
  invitations,
  codes,
  roles,
  isAdmin,
  query,
}: {
  campId: string;
  base: string;
  timeZone: string;
  invitations: Page<Invitation>;
  codes: EnrollmentCode[] | null;
  roles: AssignableRole[];
  isAdmin: boolean;
  query: { status?: string; tab?: string };
}) {
  const nav = useParamNav(`${base}/admin/invitations`, query);
  const { run, pending, online, errors } = useAdminWrite();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [emails, setEmails] = useState("");
  const [role, setRole] = useState<string>("resident");
  const [house, setHouse] = useState("");
  const [message, setMessage] = useState("");
  const [codeOpen, setCodeOpen] = useState(false);
  const [code, setCode] = useState({ label: "", house: "", maxUses: "", expiresOn: "", adminVerifies: true });
  const [shown, setShown] = useState<EnrollmentCode | null>(null);
  const [revoking, setRevoking] = useState<Invitation | null>(null);

  const send = async () => {
    const list = emails.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean);
    const r = await run(() => adminAction("sendInvitations", campId, { emails: list, role: role as RoleKey, house: house || undefined, message: message || undefined }));
    if (r) {
      setInviteOpen(false);
      setEmails("");
      const { toast } = await import("@/components/ui/toast");
      toast.add({ title: `${r.sent} invitation${r.sent === 1 ? "" : "s"} sent`, description: r.skipped.length ? `Skipped: ${r.skipped.map((s) => `${s.email} (${s.reason})`).join(", ")}` : undefined, type: r.skipped.length ? "warning" : "success" });
    }
  };
  const createCode = async () => {
    const r = await run(() =>
      adminAction("createEnrollmentCode", campId, { label: code.label, house: code.house || undefined, maxUses: code.maxUses ? Number(code.maxUses) : undefined, expiresOn: code.expiresOn, adminVerifies: code.adminVerifies }),
      { success: "Enrollment code created" },
    );
    if (r) {
      setCodeOpen(false);
      setShown(r);
    }
  };

  const columns: DataColumn<Invitation>[] = [
    { id: "email", header: "Email", cell: (i) => <span className="font-medium">{i.email}</span> },
    { id: "role", header: "Role", cell: (i) => roleLabels[i.role] },
    { id: "house", header: "House", hideOnMobile: true, cell: (i) => i.house ?? "—" },
    { id: "by", header: "Invited by", hideOnMobile: true, cell: (i) => i.invitedBy },
    { id: "status", header: "Status", cell: (i) => <StatusBadge status={invStatus[i.status]} label={label(i.status)} size="sm" /> },
    { id: "expires", header: "Expires", hideOnMobile: true, cell: (i) => <DateText value={i.expiresAt} format="date" timeZone={timeZone} /> },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (i) =>
        i.status === "pending" || i.status === "expired" ? (
          <span className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={!online || pending} onClick={() => run(() => adminAction("resendInvitation", campId, i.id), { success: `Invitation sent again to ${i.email}` })}>
              Resend
            </Button>
            {i.status === "pending" ? (
              <Button size="sm" variant="ghost" disabled={!online || pending} onClick={() => setRevoking(i)}>
                Revoke
              </Button>
            ) : null}
          </span>
        ) : null,
    },
  ];

  return (
    <Tabs defaultValue={query.tab === "codes" && codes ? "codes" : "invitations"}>
      <TabsList>
        <TabsTrigger value="invitations">Invitations</TabsTrigger>
        {codes ? <TabsTrigger value="codes">Enrollment codes</TabsTrigger> : null}
      </TabsList>
      <TabsContent value="invitations" className="space-y-4 pt-4">
        <Toolbar>
          <Button onClick={() => setInviteOpen(true)} disabled={!online}>
            <MailIcon aria-hidden />
            Invite people
          </Button>
          <FilterSelect label="Status" value={query.status ?? "all"} onChange={(v) => nav({ status: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any status" }, { value: "pending", label: "Pending" }, { value: "accepted", label: "Accepted" }, { value: "expired", label: "Expired" }, { value: "revoked", label: "Revoked" }]} />
        </Toolbar>
        {!isAdmin ? <p className="text-[13px] text-muted-foreground">You see the invitations you sent.</p> : null}
        <DataTable
          caption="Invitations"
          columns={columns}
          rows={invitations.items}
          getRowId={(i) => i.id}
          page={invitations.page}
          pageSize={invitations.pageSize}
          total={invitations.total}
          basePath={`${base}/admin/invitations`}
          mobileRow={(i) => (
            <div className="space-y-1">
              <p className="font-medium">{i.email}</p>
              <p className="text-[13px] text-muted-foreground">
                {roleLabels[i.role]}
                {i.house ? ` · House ${i.house}` : ""}
              </p>
              <StatusBadge status={invStatus[i.status]} label={label(i.status)} size="sm" />
            </div>
          )}
          empty={<EmptyState icon={MailIcon} title="No invitations" description="Invite residents by email. They get a link that expires after 14 days." />}
        />
      </TabsContent>
      {codes ? (
        <TabsContent value="codes" className="space-y-4 pt-4">
          <Button onClick={() => setCodeOpen(true)} disabled={!online}>
            <QrCodeIcon aria-hidden />
            New enrollment code
          </Button>
          {codes.length ? (
            <ul className="grid gap-3 md:grid-cols-2">
              {codes.map((c) => (
                <li key={c.id}>
                  <SectionCard
                    title={c.label}
                    action={<StatusBadge status={codeStatus[c.status]} label={label(c.status)} size="sm" />}
                  >
                    <dl className="grid grid-cols-2 gap-2 text-sm">
                      <dt className="text-muted-foreground">Code</dt>
                      <dd className="font-mono">{c.code}</dd>
                      <dt className="text-muted-foreground">Uses</dt>
                      <dd className="tabular">{c.maxUses ? `${c.uses} of ${c.maxUses}` : c.uses}</dd>
                      <dt className="text-muted-foreground">Expires</dt>
                      <dd>
                        <DateText value={c.expiresAt} format="date" timeZone={timeZone} />
                      </dd>
                      <dt className="text-muted-foreground">New households</dt>
                      <dd>{c.adminVerifies ? "You verify them" : "Join straight away"}</dd>
                    </dl>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => setShown(c)}>
                        Show QR and link
                      </Button>
                      {c.status === "active" ? (
                        <ConfirmDialog
                          trigger={<Button size="sm" variant="ghost" disabled={!online}>Revoke</Button>}
                          title={`Revoke "${c.label}"?`}
                          description="The code and its QR stop working at once. People who already joined stay."
                          confirmLabel="Revoke code"
                          tone="destructive"
                          onConfirm={async () => !!(await run(() => adminAction("revokeEnrollmentCode", campId, c.id), { success: "Code revoked" }))}
                        />
                      ) : null}
                    </div>
                  </SectionCard>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={QrCodeIcon} title="No enrollment codes" description="Codes let households join with a QR on a notice board. You choose whether you verify them." />
          )}
        </TabsContent>
      ) : null}

      <ResponsiveDialog
        open={inviteOpen}
        onOpenChange={(o) => !pending && setInviteOpen(o)}
        title="Invite people"
        description="Each person gets their own link. It works once and expires after 14 days."
        footer={
          <>
            <Button variant="outline" onClick={() => setInviteOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={send} disabled={pending || !online || !emails.trim()} aria-busy={pending}>
              Send invitations
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextArea id="inv-emails" label="Email addresses" description="Separate with commas or new lines. Up to 50." value={emails} onChange={setEmails} error={errors.emails} />
          <SelectInput id="inv-role" label="Role" value={role} onChange={setRole} options={roles.map((r) => ({ value: r.role, label: r.label }))} error={errors.role} />
          <TextInput id="inv-house" label="House (optional)" value={house} onChange={setHouse} error={errors.house} />
          <TextArea id="inv-msg" label="Personal message (optional)" value={message} onChange={setMessage} maxLength={500} />
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={codeOpen}
        onOpenChange={(o) => !pending && setCodeOpen(o)}
        title="New enrollment code"
        footer={
          <>
            <Button variant="outline" onClick={() => setCodeOpen(false)} disabled={pending}>
              Cancel
            </Button>
            <Button onClick={createCode} disabled={pending || !online} aria-busy={pending}>
              Create code
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextInput id="code-label" label="Label" description="Only admins see it, e.g. Notice board, Gate 2." value={code.label} onChange={(v) => setCode({ ...code, label: v })} error={errors.label} />
          <TextInput id="code-house" label="Limit to a house (optional)" value={code.house} onChange={(v) => setCode({ ...code, house: v })} error={errors.house} />
          <TextInput id="code-max" type="number" label="Maximum uses (optional)" value={code.maxUses} onChange={(v) => setCode({ ...code, maxUses: v })} error={errors.maxUses} />
          <DateInput id="code-exp" label="Expires on" value={code.expiresOn} onChange={(v) => setCode({ ...code, expiresOn: v })} error={errors.expiresOn} />
          <div className="flex items-center justify-between gap-3">
            <Label htmlFor="code-verify">I verify new households before they join</Label>
            <Switch id="code-verify" checked={code.adminVerifies} onCheckedChange={(v) => setCode({ ...code, adminVerifies: v })} />
          </div>
        </div>
      </ResponsiveDialog>

      <ResponsiveDialog open={!!shown} onOpenChange={(o) => !o && setShown(null)} title={shown?.label ?? "Enrollment code"}>
        {shown ? <QrCodeCard imageUrl={shown.qrImageUrl} value={shown.joinUrl} title={`Code ${shown.code}`} description="Print it or share the link. Anyone with it can ask to join." /> : null}
      </ResponsiveDialog>

      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(o) => !o && setRevoking(null)}
        title={revoking ? `Revoke the invitation to ${revoking.email}?` : "Revoke"}
        description="The link stops working at once."
        confirmLabel="Revoke invitation"
        tone="destructive"
        onConfirm={async () => !!(revoking && (await run(() => adminAction("revokeInvitation", campId, revoking.id), { success: "Invitation revoked" })))}
      />
    </Tabs>
  );
}
