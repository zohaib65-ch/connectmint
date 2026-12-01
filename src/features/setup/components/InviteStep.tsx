"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRoundIcon, MailIcon, UploadIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm, useWatch } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { DateField } from "@/components/forms/fields-advanced";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import type { StatusKey } from "@/components/shared/display/status";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { AssignableRole, EnrollmentCode, InvitationPage, InvitationStatus, SetupState } from "@/lib/api/domains/setup/types";
import { createCodeAction, inviteAction, revokeCodeAction, revokeInvitationAction } from "../actions";
import { codeSchema, inviteSchema, type CodeValues, type InviteValues } from "../schemas";
import { SetupFooter } from "./SetupFooter";
import { useSetupStep } from "./use-setup-step";

const OFFLINE = "You're offline. Connect to invite residents.";

const invitationStatus: Record<InvitationStatus, { status: StatusKey; label: string }> = {
  held: { status: "pending", label: "Sends when you publish" },
  sent: { status: "invited", label: "Sent" },
  accepted: { status: "approved", label: "Accepted" },
  expired: { status: "closed", label: "Expired" },
  revoked: { status: "cancelled", label: "Revoked" },
};
const codeStatus: Record<EnrollmentCode["status"], { status: StatusKey; label: string }> = {
  held: { status: "pending", label: "Active after publish" },
  active: { status: "active", label: "Active" },
  revoked: { status: "cancelled", label: "Revoked" },
  expired: { status: "closed", label: "Expired" },
};
const skipReason = { already_member: "already a member", already_invited: "already invited", invalid_email: "not a valid address" };

function InviteDialog({
  open,
  onOpenChange,
  campId,
  slug,
  roles,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  slug: string;
  roles: AssignableRole[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [extra, setExtra] = useState<string | null>(null);
  const form = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { emails: "", role: "resident", houseNumber: "", message: "" },
    mode: "onTouched",
  });
  const role = useWatch({ control: form.control, name: "role" });
  const householdRole = roles.find((r) => r.key === role)?.scopeType === "household";
  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setExtra(null);
      const result = await inviteAction(campId, slug, values);
      if (!result.ok) {
        if (result.problem.status === 422) setExtra(applyServerErrors(form, result.problem).join(" ") || null);
        else setExtra(result.problem.detail ?? "We couldn't prepare the invitations. Try again.");
        return;
      }
      const { created, skipped } = result.data;
      const sentNow = created.some((i) => i.status === "sent");
      if (created.length) toast.add({ title: sentNow ? "Invitations sent" : "Invitations prepared", type: "success" });
      if (skipped.length) {
        setExtra(`Skipped: ${skipped.map((s) => `${s.email} (${skipReason[s.code]})`).join(", ")}.`);
        form.setValue("emails", "");
      } else {
        form.reset();
        onOpenChange(false);
      }
      router.refresh();
    }),
  );
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Invite people"
      description="Separate addresses with commas or new lines, up to 50 at a time."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton form="invite-form" pending={pending} className="min-h-11" disabledReason={online ? undefined : OFFLINE}>
            Prepare invitations
          </SubmitButton>
        </div>
      }
    >
      <form id="invite-form" noValidate onSubmit={submit} className="space-y-4">
        {extra ? (
          <Alert>
            <AlertDescription className="text-foreground">{extra}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextareaField name="emails" control={form.control} label="Email addresses" rows={3} />
          <SelectField name="role" control={form.control} label="Role" options={roles.map((r) => ({ value: r.key, label: r.label }))} />
          {householdRole ? <TextField name="houseNumber" control={form.control} label="House number" /> : null}
          <TextareaField name="message" control={form.control} label="Message (optional)" rows={2} />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

function CodeDialog({
  open,
  onOpenChange,
  campId,
  slug,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  slug: string;
}) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [extra, setExtra] = useState<string | null>(null);
  const form = useForm<CodeValues>({
    resolver: zodResolver(codeSchema),
    defaultValues: { label: "", maxUses: "", expiresAt: "", requireAdminVerification: true },
    mode: "onTouched",
  });
  const submit = form.handleSubmit((values) =>
    startTransition(async () => {
      setExtra(null);
      const result = await createCodeAction(campId, slug, values);
      if (!result.ok) {
        if (result.problem.status === 422) setExtra(applyServerErrors(form, result.problem).join(" ") || null);
        else setExtra(result.problem.detail ?? "We couldn't create the code. Try again.");
        return;
      }
      toast.add({ title: "Enrollment code created", type: "success" });
      form.reset();
      onOpenChange(false);
      router.refresh();
    }),
  );
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create enrollment code"
      description="Residents enter this code with their house number to join."
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="ghost" className="min-h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton form="code-form" pending={pending} className="min-h-11" disabledReason={online ? undefined : OFFLINE}>
            Create code
          </SubmitButton>
        </div>
      }
    >
      <form id="code-form" noValidate onSubmit={submit} className="space-y-4">
        {extra ? (
          <Alert variant="destructive">
            <AlertDescription className="text-foreground">{extra}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField
            name="label"
            control={form.control}
            label="Label"
            description="Only admins see this, for example Phase 2 households."
          />
          <TextField name="maxUses" control={form.control} label="Maximum uses (optional)" inputMode="numeric" />
          <DateField name="expiresAt" control={form.control} label="Expires on" />
          <SwitchField name="requireAdminVerification" control={form.control} label="Admin verifies new households" />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

/** SET-04: import, secure links and enrollment codes as URL-backed tabs. */
export function InviteStep({
  campId,
  slug,
  state,
  roles,
  invitations,
  codes,
  status,
}: {
  campId: string;
  slug: string;
  state: SetupState;
  roles: AssignableRole[];
  invitations: InvitationPage;
  codes: EnrollmentCode[];
  status?: InvitationStatus;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const tab = (["import", "links", "codes"] as const).find((t) => t === params.get("tab")) ?? "import";
  const [inviteOpen, setInviteOpen] = useState(false);
  const [codeOpen, setCodeOpen] = useState(false);
  const step = useSetupStep(campId, slug, "invite", state.version, `/c/${slug}/setup/publish`);
  const href = (next: Record<string, string | undefined>) => {
    const p = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    return `${pathname}?${p}`;
  };
  const pages = Math.max(1, Math.ceil(invitations.total / invitations.pageSize));

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(new URL(url, window.location.origin).toString());
      toast.add({ title: "Link copied", type: "success" });
    } catch {
      toast.add({ title: "Couldn't copy", description: "Select the text and copy it yourself.", type: "error" });
    }
  };

  const trigger = (t: string, text: string) => (
    <TabsTrigger value={t} className="min-h-11">
      {text}
    </TabsTrigger>
  );

  return (
    <div className="space-y-6">
      {state.status === "draft" ? (
        <Alert>
          <AlertDescription className="text-foreground">
            Invitations and codes wait until you publish. Camp admin invitations go out straight away so co-admins can help you set up.
          </AlertDescription>
        </Alert>
      ) : null}
      <Tabs value={tab} onValueChange={(t) => router.replace(href({ tab: String(t), page: undefined }), { scroll: false })}>
        <TabsList className="w-full">
          {trigger("import", "Import a list")}
          {trigger("links", "Secure links")}
          {trigger("codes", "Enrollment codes")}
        </TabsList>

        <TabsContent value="import" className="space-y-4 pt-4">
          <EmptyState
            icon={UploadIcon}
            title="Import a list (recommended)"
            description="Upload a CSV of households and adults. We'll create the houses and prepare an invitation for each adult."
            action={<ButtonLink href={`/c/${slug}/admin/import`}>Import residents</ButtonLink>}
          />
        </TabsContent>

        <TabsContent value="links" className="space-y-4 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" className="min-h-11" disabled={!online} onClick={() => setInviteOpen(true)}>
              <MailIcon aria-hidden />
              Invite people
            </Button>
            <nav aria-label="Filter invitations" className="flex flex-wrap gap-1 text-sm">
              {[undefined, "held", "sent", "accepted", "revoked"].map((s) => (
                <Link
                  key={s ?? "all"}
                  href={href({ status: s, page: undefined })}
                  aria-current={status === s ? "page" : undefined}
                  className="inline-flex min-h-11 items-center rounded-control px-3 aria-[current=page]:bg-muted aria-[current=page]:font-medium"
                >
                  {s ? invitationStatus[s as InvitationStatus].label : "All"}
                </Link>
              ))}
            </nav>
          </div>
          {!online ? <p className="text-[13px] text-muted-foreground">{OFFLINE}</p> : null}
          {invitations.items.length === 0 ? (
            <EmptyState
              icon={MailIcon}
              title="No invitations yet"
              description="Invitations show here. You haven't invited anyone yet. Import your residents list, or invite people by email."
            />
          ) : (
            <>
              <ItemGroup className="gap-2 md:hidden">
                {invitations.items.map((inv) => (
                  <Item key={inv.id} variant="outline">
                    <ItemContent>
                      <ItemTitle className="break-all">{inv.email}</ItemTitle>
                      <ItemDescription>
                        {inv.roleLabel}
                        {inv.houseNumber ? ` · House ${inv.houseNumber}` : ""}
                      </ItemDescription>
                      <StatusBadge status={invitationStatus[inv.status].status} label={invitationStatus[inv.status].label} />
                    </ItemContent>
                    <ItemActions>
                      <RevokeInvitation
                        campId={campId}
                        slug={slug}
                        id={inv.id}
                        email={inv.email}
                        show={inv.status === "held" || inv.status === "sent"}
                      />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
              <Table className="hidden md:table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>House</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invitations.items.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="break-all">{inv.email}</TableCell>
                      <TableCell>{inv.roleLabel}</TableCell>
                      <TableCell>{inv.houseNumber ? <HouseChip number={inv.houseNumber} /> : "—"}</TableCell>
                      <TableCell>
                        <StatusBadge status={invitationStatus[inv.status].status} label={invitationStatus[inv.status].label} />
                      </TableCell>
                      <TableCell className="text-right">
                        <RevokeInvitation
                          campId={campId}
                          slug={slug}
                          id={inv.id}
                          email={inv.email}
                          show={inv.status === "held" || inv.status === "sent"}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {pages > 1 ? (
                <nav aria-label="Invitation pages" className="flex items-center gap-2 text-sm">
                  {invitations.page > 1 ? (
                    <ButtonLink variant="outline" href={href({ page: String(invitations.page - 1) })}>
                      Previous
                    </ButtonLink>
                  ) : null}
                  <span className="tabular">
                    Page {invitations.page} of {pages}
                  </span>
                  {invitations.page < pages ? (
                    <ButtonLink variant="outline" href={href({ page: String(invitations.page + 1) })}>
                      Next
                    </ButtonLink>
                  ) : null}
                </nav>
              ) : null}
            </>
          )}
        </TabsContent>

        <TabsContent value="codes" className="space-y-4 pt-4">
          <Button type="button" className="min-h-11" disabled={!online} onClick={() => setCodeOpen(true)}>
            <KeyRoundIcon aria-hidden />
            Create code
          </Button>
          {!online ? <p className="text-[13px] text-muted-foreground">{OFFLINE}</p> : null}
          {codes.length === 0 ? (
            <EmptyState
              icon={KeyRoundIcon}
              title="No enrollment codes yet"
              description="Enrollment codes let residents join without an email invite. You haven't created one yet."
            />
          ) : (
            <ItemGroup className="gap-2">
              {codes.map((c) => (
                <Item key={c.id} variant="outline">
                  <ItemContent>
                    <ItemTitle>{c.label}</ItemTitle>
                    <ItemDescription>
                      <span className="font-mono">{c.code}</span> · {c.uses}
                      {c.maxUses ? ` of ${c.maxUses}` : ""} uses · Expires {c.expiresAt}
                    </ItemDescription>
                    <StatusBadge status={codeStatus[c.status].status} label={codeStatus[c.status].label} />
                  </ItemContent>
                  <ItemActions className="flex-wrap">
                    <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => copy(c.joinUrl)}>
                      Copy link
                    </Button>
                    {c.status === "held" || c.status === "active" ? (
                      <ConfirmDialog
                        trigger={
                          <Button type="button" variant="ghost" size="sm" className="min-h-11" disabled={!online}>
                            Revoke
                          </Button>
                        }
                        tone="destructive"
                        title="Revoke this code?"
                        description="Nobody can join with it after this."
                        confirmLabel="Revoke code"
                        onConfirm={async () => {
                          const r = await revokeCodeAction(campId, slug, c.id);
                          toast.add(
                            r.ok
                              ? { title: "Enrollment code revoked", type: "success" }
                              : { title: "Code not revoked", description: r.problem.detail, type: "error" },
                          );
                          router.refresh();
                        }}
                      />
                    ) : null}
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </TabsContent>
      </Tabs>

      {step.problem ? (
        <Alert variant="destructive">
          <AlertTitle>Step not saved</AlertTitle>
          <AlertDescription className="text-foreground">{step.problem.detail ?? "Try again."}</AlertDescription>
        </Alert>
      ) : null}
      <SetupFooter
        backHref={`/c/${slug}/setup/structure`}
        onSkip={step.skip}
        skipPending={step.skipping}
        primaryLabel="Continue"
        onPrimary={step.complete}
        primaryPending={step.completing}
        offlineReason="Connect to invite residents."
      />
      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} campId={campId} slug={slug} roles={roles} />
      <CodeDialog open={codeOpen} onOpenChange={setCodeOpen} campId={campId} slug={slug} />
    </div>
  );
}

function RevokeInvitation({ campId, slug, id, email, show }: { campId: string; slug: string; id: string; email: string; show: boolean }) {
  const router = useRouter();
  const online = useOnline();
  if (!show) return null;
  return (
    <ConfirmDialog
      trigger={
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="min-h-11"
          disabled={!online}
          aria-label={`Revoke invitation for ${email}`}
        >
          Revoke
        </Button>
      }
      tone="destructive"
      title="Revoke this invitation?"
      description="The link stops working at once."
      confirmLabel="Revoke invitation"
      onConfirm={async () => {
        const r = await revokeInvitationAction(campId, slug, id);
        toast.add(
          r.ok
            ? { title: "Invitation revoked", type: "success" }
            : { title: "Invitation not revoked", description: r.problem.detail, type: "error" },
        );
        router.refresh();
      }}
    />
  );
}
