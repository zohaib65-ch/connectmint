"use client";

import { mainSideGrid } from "@/components/shared/layout-classes";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon, InboxIcon, MailIcon, PlusIcon, RefreshCwIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { useForm, type Control, type FieldValues } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { SelectField, SwitchField, TextField } from "@/components/forms/fields";
import { ComboboxField, ToggleGroupField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { MetaList } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type {
  Delivery,
  EmailType,
  Inbox,
  InboundReply,
  MaintenanceCategory,
  MaintenanceLocation,
  Recipient,
  RoutingRule,
  TestMatchResult,
  Urgency,
} from "@/lib/api/domains/maintenance/types";
import type { Problem } from "@/lib/api/problem";
import { formatInZone } from "@/lib/format/date";
import {
  addInboxAction,
  addRecipientAction,
  deleteRuleAction,
  removeTargetAction,
  reorderRulesAction,
  resendVerificationAction,
  retryDeliveryAction,
  saveRuleAction,
  setDisabledAction,
  testEmailAction,
  testMatchAction,
  type ActionResult,
} from "../actions";
import {
  deliveryBadge,
  deliveryTypeLabels,
  emailTypeLabels,
  inboundBadge,
  inboundLabels,
  urgencyLabels,
  verificationBadge,
} from "../labels";
import { inboxSchema, recipientSchema, ruleSchema } from "../schemas";
import { LinkTabs } from "./common";
import { MetaLine } from "@/components/shared/display/MetaLine";

export type RoutingTab = "rules" | "recipients" | "inboxes" | "deliveries" | "inbound";

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  tab: RoutingTab;
  rules: { items: RoutingRule[]; version: number };
  recipients: Recipient[];
  inboxes: Inbox[];
  deliveries: { items: Delivery[]; total: number };
  inbound: InboundReply[];
  categories: MaintenanceCategory[];
  locations: MaintenanceLocation[];
  mockMode: boolean;
};

type DialogState =
  | { kind: "rule"; rule?: RoutingRule }
  | { kind: "tester" }
  | { kind: "recipient" }
  | { kind: "inbox" }
  | { kind: "confirm"; title: string; description: string; label: string; run: () => Promise<ActionResult<unknown>>; success: string }
  | null;

/** MNT-06 Email routing: rules, recipients, shared inboxes, delivery log, inbound replies. */
export function Routing(p: Props) {
  const router = useRouter();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [moving, setMoving] = useState<string | null>(null);
  const [alert, setAlert] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const answer = <T,>(res: ActionResult<T>, success: string | ((d: T) => string)) => {
    if (res.ok) {
      toast.add({ title: typeof success === "string" ? success : success(res.data), type: "success" });
      setAlert(null);
    } else setAlert(res.problem.detail ?? res.problem.errors?.[0]?.message ?? res.problem.title);
    router.refresh();
    return res.ok;
  };
  const tabHref = (t: RoutingTab) => `${p.base}/admin/maintenance-routing?tab=${t}`;
  const name = (id: string) => p.recipients.find((r) => r.id === id) ?? p.inboxes.find((i) => i.id === id);
  const catName = (id: string) => p.categories.find((c) => c.id === id)?.name ?? id;
  const locName = (id: string) => (id === "house" ? "My house" : (p.locations.find((l) => l.id === id)?.name ?? id));

  const move = async (index: number, delta: number) => {
    const ids = p.rules.items.map((r) => r.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved!);
    setMoving(moved!);
    const res = await reorderRulesAction(p.campId, ids, p.rules.version);
    setMoving(null);
    if (!res.ok && res.problem.status === 412) {
      setAlert("Someone else changed the rule order. Here's the latest order.");
      router.refresh();
      return;
    }
    answer(res, "Rule moved");
  };

  const targetRow = (kind: "recipient" | "inbox", t: Recipient | Inbox) => {
    const label = "name" in t ? t.name : t.label;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" />}>
          <EllipsisIcon aria-hidden />
          <span className="sr-only">Actions for {label}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {t.status === "pending_verification" || t.status === "bounced" ? (
            <DropdownMenuItem
              className="min-h-11"
              onClick={async () => {
                const res = await resendVerificationAction(p.campId, kind, t.id);
                answer(res, "Verification email sent");
              }}
            >
              Resend verification
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            className="min-h-11"
            onClick={async () => {
              const res = await setDisabledAction(p.campId, kind, t.id, t.status !== "disabled", t.version);
              const noun = kind === "recipient" ? "Recipient" : "Inbox";
              answer(res, t.status === "disabled" ? `${noun} enabled` : `${noun} disabled`);
            }}
          >
            {t.status === "disabled" ? "Enable" : "Disable"}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="min-h-11"
            variant="destructive"
            onClick={() =>
              setDialog({
                kind: "confirm",
                title: `Remove ${label}?`,
                description: t.ruleCount
                  ? `${label} is used in ${t.ruleCount} rule${t.ruleCount === 1 ? "" : "s"}. They'll stop emailing this address.`
                  : "They'll stop getting maintenance emails.",
                label: kind === "recipient" ? "Remove recipient" : "Remove inbox",
                run: () => removeTargetAction(p.campId, kind, t.id, t.version),
                success: kind === "recipient" ? "Recipient removed" : "Inbox removed",
              })
            }
          >
            {kind === "recipient" ? "Remove recipient" : "Remove inbox"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const when = (iso?: string) => (iso ? formatInZone(iso, "datetime", p.timeZone) : "Never");

  const recipientCols: DataColumn<Recipient>[] = [
    { id: "name", header: "Name", cell: (r) => r.name },
    { id: "email", header: "Email", cell: (r) => r.email },
    { id: "status", header: "Status", cell: (r) => <StatusBadge {...verificationBadge[r.status]} size="sm" /> },
    { id: "rules", header: "Used in rules", cell: (r) => <span className="tabular-nums">{r.ruleCount}</span> },
    { id: "last", header: "Last delivery", cell: (r) => when(r.lastDeliveryAt) },
    { id: "actions", header: "Actions", cell: (r) => targetRow("recipient", r), align: "end" },
  ];
  const inboxCols: DataColumn<Inbox>[] = [
    { id: "label", header: "Label", cell: (r) => r.label },
    { id: "email", header: "Address", cell: (r) => r.email },
    { id: "status", header: "Status", cell: (r) => <StatusBadge {...verificationBadge[r.status]} size="sm" /> },
    { id: "rules", header: "Used in rules", cell: (r) => <span className="tabular-nums">{r.ruleCount}</span> },
    { id: "reply", header: "Reply-to on emails", cell: (r) => (r.useAsReplyTo ? "On" : "Off") },
    { id: "actions", header: "Actions", cell: (r) => targetRow("inbox", r), align: "end" },
  ];
  const deliveryActions = (d: Delivery) => (
    <span className="flex flex-wrap justify-end gap-1">
      {p.mockMode && d.previewLink ? (
        <Link href={d.previewLink} className="inline-flex min-h-11 items-center px-2 text-sm underline underline-offset-2">
          Open email link<span className="sr-only"> for {d.subject}</span>
        </Link>
      ) : null}
      {d.status === "failed" || d.status === "bounced" ? (
        <Button
          variant="outline"
          size="sm"
          className="h-11"
          onClick={async () => {
            const res = await retryDeliveryAction(p.campId, d.id);
            answer(res, "Delivery retried");
          }}
        >
          Retry<span className="sr-only"> {d.subject}</span>
        </Button>
      ) : null}
    </span>
  );
  const deliveryCols: DataColumn<Delivery>[] = [
    { id: "time", header: "Time", cell: (d) => <time dateTime={d.createdAt}>{formatInZone(d.createdAt, "datetime", p.timeZone)}</time> },
    {
      id: "request",
      header: "Request",
      cell: (d) =>
        d.request ? (
          <Link className="underline underline-offset-2" href={`${p.base}/maintenance/${d.request.id}`}>
            {d.request.reference}
          </Link>
        ) : (
          "None"
        ),
    },
    { id: "recipient", header: "Recipient", cell: (d) => d.recipient.email },
    { id: "subject", header: "Subject", cell: (d) => d.subject },
    { id: "rule", header: "Rule", cell: (d) => d.rule?.name ?? "None" },
    { id: "type", header: "Email type", cell: (d) => deliveryTypeLabels[d.type] },
    { id: "status", header: "Status", cell: (d) => <StatusBadge {...deliveryBadge[d.status]} size="sm" /> },
    { id: "error", header: "Error detail", cell: (d) => d.error ?? "" },
    { id: "actions", header: "Actions", cell: deliveryActions, align: "end" },
  ];
  const inboundCols: DataColumn<InboundReply>[] = [
    { id: "received", header: "Received", cell: (x) => formatInZone(x.receivedAt, "datetime", p.timeZone) },
    { id: "from", header: "From", cell: (x) => x.from },
    {
      id: "request",
      header: "Request",
      cell: (x) =>
        x.request ? (
          <Link className="underline underline-offset-2" href={`${p.base}/maintenance/${x.request.id}`}>
            {x.request.reference}
          </Link>
        ) : (
          "None"
        ),
    },
    {
      id: "status",
      header: "Status",
      cell: (x) => <StatusBadge status={inboundBadge[x.status]} label={inboundLabels[x.status]} size="sm" />,
    },
  ];

  const table = <T,>(
    cols: DataColumn<T>[],
    rows: T[],
    getId: (r: T) => string,
    mobile: (r: T) => ReactNode,
    empty: ReactNode,
    caption: string,
    total = rows.length,
  ) => (
    <DataTable
      caption={caption}
      columns={cols}
      rows={rows}
      getRowId={getId}
      mobileRow={mobile}
      page={1}
      pageSize={Math.max(total, 1)}
      total={total}
      empty={empty}
    />
  );

  const onlyDefault = p.rules.items.length === 1 && !p.recipients.length;

  let body: ReactNode;
  if (p.tab === "rules") {
    body = onlyDefault ? (
      <EmptyState
        icon={MailIcon}
        title="Routing rules decide who gets maintenance emails"
        description="Add a verified recipient so the default rule can send."
        action={
          <Button className="h-11" onClick={() => setDialog({ kind: "recipient" })}>
            Add recipient
          </Button>
        }
      />
    ) : (
      <div className={mainSideGrid}>
        <ol aria-label="Routing rules" className="divide-y rounded-card border bg-card shadow-card">
          {p.rules.items.map((rule, i) => {
            const skipped = [...rule.recipientIds, ...rule.inboxIds].map(name).filter((t) => t && t.status !== "verified");
            return (
              <li key={rule.id} className="flex gap-3 px-4 py-3" data-rule={rule.name}>
                <span className="mt-0.5 font-semibold tabular-nums">{rule.position}</span>
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <p className="font-medium">{rule.isDefault ? "Default: used when no other rule matches" : rule.name}</p>
                  {rule.isDefault ? null : (
                    <MetaList
                      items={[
                        { label: "Categories", value: rule.conditions.categoryIds.map(catName).join(", ") || "Any" },
                        { label: "Locations", value: rule.conditions.locations.map(locName).join(", ") || "Any" },
                        { label: "Urgency", value: rule.conditions.urgencies.map((u) => urgencyLabels[u]).join(", ") || "Any" },
                      ]}
                    />
                  )}
                  <p className="text-sm">
                    <span className="text-muted-foreground">Recipients: </span>
                    {[...rule.recipientIds, ...rule.inboxIds]
                      .map(name)
                      .filter(Boolean)
                      .map((t) => ("name" in t! ? t!.name : (t as Inbox).label))
                      .join(", ") || "None yet"}
                  </p>
                  {skipped.length ? (
                    <span className="flex flex-wrap items-center gap-2 text-sm">
                      {skipped.map((t) => (
                        <span key={t!.id} className="inline-flex items-center gap-1">
                          {"name" in t! ? t!.name : (t as Inbox).label}
                          <StatusBadge {...verificationBadge[t!.status]} size="sm" />
                        </span>
                      ))}
                      <span className="text-muted-foreground">Skipped until verified</span>
                    </span>
                  ) : null}
                  <p className="text-sm text-muted-foreground">Emails: {rule.emailTypes.map((t) => emailTypeLabels[t]).join(", ")}</p>
                </div>
                <div className="flex items-start gap-1">
                  {moving === rule.id ? <Spinner aria-label="Moving rule" /> : null}
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" />}>
                      <EllipsisIcon aria-hidden />
                      <span className="sr-only">Actions for {rule.isDefault ? "the default rule" : rule.name}</span>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem className="min-h-11" onClick={() => setDialog({ kind: "rule", rule })}>
                        Edit rule
                      </DropdownMenuItem>
                      {!rule.isDefault && i > 0 ? (
                        <DropdownMenuItem className="min-h-11" disabled={Boolean(moving)} onClick={() => move(i, -1)}>
                          <ArrowUpIcon aria-hidden />
                          Move up
                        </DropdownMenuItem>
                      ) : null}
                      {!rule.isDefault && i < p.rules.items.length - 2 ? (
                        <DropdownMenuItem className="min-h-11" disabled={Boolean(moving)} onClick={() => move(i, 1)}>
                          <ArrowDownIcon aria-hidden />
                          Move down
                        </DropdownMenuItem>
                      ) : null}
                      <DropdownMenuItem
                        className="min-h-11"
                        onClick={async () => {
                          const res = await testEmailAction(p.campId, rule.id);
                          answer(
                            res,
                            (d) => `Test email sent to ${d.deliveryIds.length} recipient${d.deliveryIds.length === 1 ? "" : "s"}`,
                          );
                        }}
                      >
                        Send test email
                      </DropdownMenuItem>
                      {!rule.isDefault ? (
                        <DropdownMenuItem
                          className="min-h-11"
                          variant="destructive"
                          onClick={() =>
                            setDialog({
                              kind: "confirm",
                              title: `Delete rule ${rule.name}?`,
                              description: "Requests it matched will go to the next matching rule.",
                              label: "Delete rule",
                              run: () => deleteRuleAction(p.campId, rule.id, rule.version),
                              success: "Rule deleted",
                            })
                          }
                        >
                          Delete rule
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            );
          })}
        </ol>
        <aside className="hidden rounded-card border bg-muted p-4 text-sm lg:block">
          Rules run top to bottom; the first match sends the email. The default rule is always last and catches everything else.
        </aside>
      </div>
    );
  } else if (p.tab === "recipients") {
    body = table(
      recipientCols,
      p.recipients,
      (r) => r.id,
      (r) => (
        <div className="flex w-full items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="font-medium">{r.name}</span>
            <span className="truncate text-sm">{r.email}</span>
            <StatusBadge {...verificationBadge[r.status]} size="sm" />
          </div>
          {targetRow("recipient", r)}
        </div>
      ),
      <EmptyState
        icon={UsersIcon}
        title="People who get maintenance emails show here"
        description="No recipients yet."
        action={
          <Button className="h-11" onClick={() => setDialog({ kind: "recipient" })}>
            Add recipient
          </Button>
        }
      />,
      "Recipients",
    );
  } else if (p.tab === "inboxes") {
    body = table(
      inboxCols,
      p.inboxes,
      (r) => r.id,
      (r) => (
        <div className="flex w-full items-start justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-1">
            <span className="font-medium">{r.label}</span>
            <span className="truncate text-sm">{r.email}</span>
            <StatusBadge {...verificationBadge[r.status]} size="sm" />
          </div>
          {targetRow("inbox", r)}
        </div>
      ),
      <EmptyState
        icon={InboxIcon}
        title="Team mailboxes show here"
        description="Add one if your crew shares an address."
        action={
          <Button className="h-11" onClick={() => setDialog({ kind: "inbox" })}>
            Add shared inbox
          </Button>
        }
      />,
      "Shared inboxes",
    );
  } else if (p.tab === "deliveries") {
    body = (
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          <FilterSheet keys={["status", "type"]} description="Filter the delivery log.">
            {(draft, set) => (
              <>
                <FilterSelect
                  id="d-status"
                  label="Status"
                  value={draft.status ?? ""}
                  onChange={(v) => set("status", v)}
                  options={Object.entries(deliveryBadge).map(([value, b]) => ({ value, label: b.label }))}
                />
                <FilterSelect
                  id="d-type"
                  label="Email type"
                  value={draft.type ?? ""}
                  onChange={(v) => set("type", v)}
                  options={Object.entries(deliveryTypeLabels).map(([value, label]) => ({ value, label }))}
                />
              </>
            )}
          </FilterSheet>
          <Button
            variant="outline"
            className="h-11"
            disabled={refreshing}
            onClick={() => {
              setRefreshing(true);
              router.refresh();
              window.setTimeout(() => setRefreshing(false), 800);
            }}
          >
            {refreshing ? <Spinner aria-hidden /> : <RefreshCwIcon aria-hidden />}
            Refresh
          </Button>
        </div>
        {p.mockMode ? (
          <p className="text-sm text-muted-foreground">
            Demo data: no email leaves ConnectMint. Each email is logged here and moves from Queued to Sent to Delivered over a few seconds.
          </p>
        ) : null}
        {table(
          deliveryCols,
          p.deliveries.items,
          (d) => d.id,
          (d) => (
            <div className="flex w-full flex-col gap-1">
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{d.subject}</span>
                <StatusBadge {...deliveryBadge[d.status]} size="sm" />
              </span>
              <span className="truncate text-sm">{d.recipient.email}</span>
              <span className="text-[13px] text-muted-foreground">
                <MetaLine>
                  {deliveryTypeLabels[d.type]}
                  {formatInZone(d.createdAt, "datetime", p.timeZone)}
                </MetaLine>
              </span>
              {d.error ? <span className="text-[13px] text-muted-foreground">{d.error}</span> : null}
              {deliveryActions(d)}
            </div>
          ),
          <EmptyState icon={MailIcon} title="Emails sent for maintenance requests show here" description="Nothing has been sent yet." />,
          "Delivery log",
        )}
      </div>
    );
  } else {
    body = table(
      inboundCols,
      p.inbound,
      (x) => x.id,
      (x) => (
        <div className="flex w-full flex-col gap-1">
          <span className="truncate font-medium">{x.from}</span>
          <StatusBadge status={inboundBadge[x.status]} label={inboundLabels[x.status]} size="sm" />
          <span className="text-[13px] text-muted-foreground">
            <MetaLine>
              {x.request?.reference ?? "No request"}
              {formatInZone(x.receivedAt, "datetime", p.timeZone)}
            </MetaLine>
          </span>
        </div>
      ),
      <EmptyState icon={MailIcon} title="Email replies to maintenance requests show here" description="No one has replied by email yet." />,
      "Inbound replies",
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {p.tab === "rules" ? (
          <>
            <Button className="h-11" onClick={() => setDialog({ kind: "rule" })}>
              <PlusIcon aria-hidden />
              Add rule
            </Button>
            <Button variant="outline" className="h-11" onClick={() => setDialog({ kind: "tester" })}>
              Which rule matches?
            </Button>
          </>
        ) : p.tab === "recipients" ? (
          <Button className="h-11" onClick={() => setDialog({ kind: "recipient" })}>
            <PlusIcon aria-hidden />
            Add recipient
          </Button>
        ) : p.tab === "inboxes" ? (
          <Button className="h-11" onClick={() => setDialog({ kind: "inbox" })}>
            <PlusIcon aria-hidden />
            Add shared inbox
          </Button>
        ) : null}
      </div>
      <LinkTabs
        label="Email routing sections"
        current={p.tab}
        tabs={[
          { id: "rules", label: "Routing rules", href: tabHref("rules") },
          { id: "recipients", label: "Recipients", href: tabHref("recipients") },
          { id: "inboxes", label: "Shared inboxes", href: tabHref("inboxes") },
          { id: "deliveries", label: "Delivery log", href: tabHref("deliveries") },
          { id: "inbound", label: "Inbound replies", href: tabHref("inbound") },
        ]}
      />
      {alert ? (
        <Alert className="border-attention bg-attention-soft">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground">
            {alert}
            <Button variant="outline" size="sm" className="h-11" onClick={() => setAlert(null)}>
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      {body}
      {dialog?.kind === "rule" ? <RuleDialog {...p} rule={dialog.rule} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "tester" ? <TesterDialog {...p} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "recipient" || dialog?.kind === "inbox" ? (
        <TargetDialog campId={p.campId} kind={dialog.kind} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "confirm" ? (
        <ConfirmDialogInline {...dialog} onClose={() => setDialog(null)} onDone={(res) => answer(res, dialog.success)} />
      ) : null}
    </div>
  );
}

function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const all = [{ value: "", label: "Any" }, ...options];
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select items={all} value={value} onValueChange={(v) => onChange(String(v ?? ""))}>
        <SelectTrigger id={id} className="h-11 w-full">
          <SelectValue placeholder="Any" />
        </SelectTrigger>
        <SelectContent>
          {all.map((o) => (
            <SelectItem key={o.value || "any"} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function DialogFrame({
  title,
  description,
  formId,
  pending,
  label,
  onClose,
  children,
  destructive,
}: {
  title: string;
  description?: string;
  formId: string;
  pending: boolean;
  label: string;
  onClose: () => void;
  children: ReactNode;
  destructive?: boolean;
}) {
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !pending && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton form={formId} className="h-11" pending={pending} variant={destructive ? "destructive" : "default"}>
            {label}
          </SubmitButton>
        </>
      }
    >
      {children}
    </ResponsiveDialog>
  );
}

function useAlertForm() {
  const [alert, setAlert] = useState<string | null>(null);
  const fail = (form: Parameters<typeof applyServerErrors>[0], p: Problem) => {
    const unmapped = applyServerErrors(form, p);
    setAlert(unmapped.length ? unmapped.join(" ") : null);
  };
  return { alert, fail };
}

function Unmapped({ text }: { text: string | null }) {
  return text ? (
    <Alert variant="destructive" className="bg-destructive-soft">
      <AlertDescription className="text-foreground">{text}</AlertDescription>
    </Alert>
  ) : null;
}

function RuleDialog({
  campId,
  rule,
  recipients,
  inboxes,
  categories,
  locations,
  onClose,
}: Props & { rule?: RoutingRule; onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const isDefault = Boolean(rule?.isDefault);
  const form = useForm({
    resolver: zodResolver(ruleSchema(isDefault)),
    defaultValues: {
      name: rule?.name ?? "",
      categoryIds: rule?.conditions.categoryIds ?? [],
      locations: rule?.conditions.locations ?? [],
      urgencies: rule?.conditions.urgencies ?? [],
      recipients: [...(rule?.recipientIds ?? []).map((x) => `r:${x}`), ...(rule?.inboxIds ?? []).map((x) => `i:${x}`)],
      escalationRecipientIds: rule?.escalationRecipientIds ?? [],
      emailTypes: rule?.emailTypes ?? ["new_request", "status_change"],
    },
  });
  const c = form.control as unknown as Control<FieldValues>;
  const { alert, fail } = useAlertForm();
  const verified = [
    ...recipients.filter((r) => r.status === "verified").map((r) => ({ value: `r:${r.id}`, label: `${r.name} (${r.email})` })),
    ...inboxes.filter((r) => r.status === "verified").map((r) => ({ value: `i:${r.id}`, label: `${r.label} (shared inbox)` })),
  ];
  const unverified = [...recipients, ...inboxes].filter((r) => r.status !== "verified");
  const submit = form.handleSubmit(async (v) => {
    const res = await saveRuleAction(
      campId,
      rule?.id ?? null,
      {
        name: isDefault ? (rule?.name ?? "Default") : v.name,
        conditions: { categoryIds: v.categoryIds, locations: v.locations, urgencies: v.urgencies as Urgency[] },
        recipientIds: v.recipients.filter((x) => x.startsWith("r:")).map((x) => x.slice(2)),
        inboxIds: v.recipients.filter((x) => x.startsWith("i:")).map((x) => x.slice(2)),
        escalationRecipientIds: v.escalationRecipientIds,
        emailTypes: v.emailTypes as EmailType[],
      },
      rule?.version ?? 0,
    );
    if (res.ok) {
      toast.add({ title: "Rule saved", type: "success" });
      onClose();
      router.refresh();
      return;
    }
    fail(form as never, {
      ...res.problem,
      errors: res.problem.errors?.map((e) => ({ ...e, field: e.field === "recipientIds" ? "recipients" : e.field })),
    });
  });
  const conditionsError = (form.formState.errors as { conditions?: { message?: string } }).conditions?.message;
  return (
    <DialogFrame
      title={rule ? (isDefault ? "Edit the default rule" : `Edit rule ${rule.name}`) : "Add rule"}
      formId={formId}
      pending={form.formState.isSubmitting}
      label="Save rule"
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {isDefault ? null : (
          <>
            <TextField name="name" control={c} label="Rule name" placeholder="Pool and gym" />
            <ComboboxField
              name="categoryIds"
              control={c}
              label="Categories (optional)"
              multiple
              options={categories.map((x) => ({ value: x.id, label: x.name }))}
            />
            <ComboboxField
              name="locations"
              control={c}
              label="Locations (optional)"
              multiple
              options={[{ value: "house", label: "My house" }, ...locations.map((l) => ({ value: l.id, label: l.name }))]}
            />
            <ToggleGroupField
              name="urgencies"
              control={c}
              label="Urgency (optional)"
              multiple
              options={Object.entries(urgencyLabels).map(([value, label]) => ({ value, label }))}
            />
            {conditionsError ? <FieldError>{conditionsError}</FieldError> : null}
          </>
        )}
        <ComboboxField
          name="recipients"
          control={c}
          label="Recipients"
          multiple
          options={verified}
          description={unverified.length ? `Verify this address first: ${unverified.map((u) => u.email).join(", ")}.` : undefined}
        />
        <ComboboxField
          name="escalationRecipientIds"
          control={c}
          label="Escalation recipients (optional)"
          multiple
          options={recipients.filter((r) => r.status === "verified").map((r) => ({ value: r.id, label: r.name }))}
        />
        <ToggleGroupField
          name="emailTypes"
          control={c}
          label="Email types"
          multiple
          options={Object.entries(emailTypeLabels).map(([value, label]) => ({ value, label }))}
        />
        <Unmapped text={alert} />
      </form>
    </DialogFrame>
  );
}

function TesterDialog({ campId, categories, locations, onClose }: Props & { onClose: () => void }) {
  const formId = useId();
  const [result, setResult] = useState<TestMatchResult | null>(null);
  const form = useForm({ defaultValues: { categoryId: categories[0]?.id ?? "", location: "house", urgency: "normal" } });
  const c = form.control as unknown as Control<FieldValues>;
  const submit = form.handleSubmit(async (v) => {
    const res = await testMatchAction(campId, {
      categoryId: v.categoryId,
      location: v.location === "house" ? { type: "house" } : { type: "common", areaId: v.location },
      urgency: v.urgency as Urgency,
    });
    if (res.ok) setResult(res.data);
  });
  return (
    <DialogFrame
      title="Which rule matches?"
      description="Pick a request's details to see who would get the email."
      formId={formId}
      pending={form.formState.isSubmitting}
      label="Check"
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <SelectField name="categoryId" control={c} label="Category" options={categories.map((x) => ({ value: x.id, label: x.name }))} />
        <SelectField
          name="location"
          control={c}
          label="Location"
          options={[{ value: "house", label: "My house" }, ...locations.map((l) => ({ value: l.id, label: l.name }))]}
        />
        <SelectField
          name="urgency"
          control={c}
          label="Urgency"
          options={Object.entries(urgencyLabels).map(([value, label]) => ({ value, label }))}
        />
        {result ? (
          <div aria-live="polite" className="rounded-card border p-3 text-sm">
            <p className="font-medium">Matches: {result.rule.name}</p>
            <ul className="mt-2 flex flex-col gap-1">
              {[...result.recipients, ...result.inboxes].map((t) => (
                <li key={t.id}>
                  {t.name} ({t.email}): {t.willSend ? "will get it" : "skipped until verified"}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </form>
    </DialogFrame>
  );
}

function TargetDialog({ campId, kind, onClose }: { campId: string; kind: "recipient" | "inbox"; onClose: () => void }) {
  const router = useRouter();
  const formId = useId();
  const form = useForm<Record<string, unknown>>({
    resolver: zodResolver(kind === "recipient" ? recipientSchema : inboxSchema) as never,
    defaultValues: kind === "recipient" ? { name: "", email: "" } : { label: "", email: "", useAsReplyTo: false },
  });
  const c = form.control as unknown as Control<FieldValues>;
  const { alert, fail } = useAlertForm();
  const submit = form.handleSubmit(async (v) => {
    const res =
      kind === "recipient"
        ? await addRecipientAction(campId, { name: String(v.name), email: String(v.email) })
        : await addInboxAction(campId, { label: String(v.label), email: String(v.email), useAsReplyTo: Boolean(v.useAsReplyTo) });
    if (res.ok) {
      toast.add({ title: `Verification email sent to ${res.data.email}`, type: "success" });
      onClose();
      router.refresh();
      return;
    }
    fail(form as never, res.problem);
  });
  return (
    <DialogFrame
      title={kind === "recipient" ? "Add recipient" : "Add shared inbox"}
      description="We'll send a verification email. Emails start once the address is confirmed."
      formId={formId}
      pending={form.formState.isSubmitting}
      label={kind === "recipient" ? "Add recipient" : "Add shared inbox"}
      onClose={onClose}
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {kind === "recipient" ? (
          <TextField name="name" control={c} label="Recipient name" autoComplete="off" />
        ) : (
          <TextField name="label" control={c} label="Inbox label" placeholder="Maintenance desk" />
        )}
        <TextField
          name="email"
          control={c}
          label={kind === "recipient" ? "Email" : "Inbox address"}
          type="email"
          inputMode="email"
          autoComplete="off"
        />
        {kind === "inbox" ? (
          <SwitchField
            name="useAsReplyTo"
            control={c}
            label="Use as reply-to"
            description="Replies to maintenance emails go to this inbox."
          />
        ) : null}
        <Unmapped text={alert} />
      </form>
    </DialogFrame>
  );
}

function ConfirmDialogInline({
  title,
  description,
  label,
  run,
  onClose,
  onDone,
}: {
  title: string;
  description: string;
  label: string;
  run: () => Promise<ActionResult<unknown>>;
  onClose: () => void;
  onDone: (res: ActionResult<unknown>) => boolean;
}) {
  const formId = useId();
  const [pending, setPending] = useState(false);
  return (
    <DialogFrame title={title} description={description} formId={formId} pending={pending} label={label} destructive onClose={onClose}>
      <form
        id={formId}
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setPending(true);
          const res = await run();
          setPending(false);
          onDone(res);
          onClose();
        }}
      />
    </DialogFrame>
  );
}
