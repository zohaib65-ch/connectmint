"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { EllipsisVerticalIcon, InboxIcon, SearchIcon, UserPlusIcon, UsersIcon, WifiOffIcon } from "lucide-react";
import { Pager } from "@/components/shared/data/Pager";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { PersonField } from "@/components/forms/fields-choice";
import { DataTable } from "@/components/shared/data/DataTable";
import { AuditTimeline } from "@/components/shared/data/timelines";
import { hrefWith } from "@/components/shared/data/url-params";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger, tabsCountClassName } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type {
  AuditEntry,
  Committee,
  CommitteeRole,
  Member,
  MemberRole,
  MembershipRequest,
  PersonRef,
} from "@/lib/api/domains/committees/types";
import { cn } from "@/lib/utils";
import { useForm } from "react-hook-form";
import {
  assignRoleAction,
  cancelInvitationAction,
  candidatesAction,
  decideRequestAction,
  inviteMembersAction,
  removeMemberAction,
} from "../actions";
import { auditActionLabels, roleLabels } from "../copy";
import { LeaveDialog } from "./Dashboard";

const PAGE = 25;
const roleFilter = (manage: boolean): MemberRole[] => [
  "chair",
  "co_chair",
  "secretary",
  "treasurer",
  "member",
  ...(manage ? (["invited"] as const) : []),
];

function Person({ p }: { p: PersonRef }) {
  return (
    <span className="flex items-center gap-2">
      <Avatar className="size-8">
        <AvatarFallback className="bg-muted">
          <PersonPlaceholder />
        </AvatarFallback>
      </Avatar>
      <span className="font-medium">{p.name}</span>
    </span>
  );
}

type Dialog =
  | { kind: "role"; member: Member }
  | { kind: "remove"; member: Member }
  | { kind: "decline"; request: MembershipRequest }
  | { kind: "invite" }
  | { kind: "leave" }
  | null;

/** COM-05 Members, Requests and History. */
export function Members({
  campId,
  committee,
  meId,
  members,
  requests,
  audit,
  timeZone,
}: {
  campId: string;
  committee: Committee;
  meId: string;
  members: Member[];
  requests: MembershipRequest[];
  audit: AuditEntry[];
  timeZone: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const v = committee.viewer;
  const manage = v.canManageMembers;
  const tabParam = params.get("tab");
  const tab = manage && (tabParam === "requests" || tabParam === "history") ? tabParam : "members";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [q, setQ] = useState(params.get("q") ?? "");
  const [dialog, setDialog] = useState<Dialog>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const role = params.get("role") ?? "all";
  const paused = committee.status !== "active";

  useEffect(() => {
    const current = params.get("q") ?? "";
    if (q.trim() === current) return;
    const t = setTimeout(() => router.replace(hrefWith(pathname, params, { q: q.trim() || null, page: null })), 350);
    return () => clearTimeout(t);
  }, [q, params, pathname, router]);

  useEffect(() => {
    if (!highlight) return;
    const t = setTimeout(() => setHighlight(null), 1200);
    return () => clearTimeout(t);
  }, [highlight]);

  if (!online)
    return (
      <EmptyState
        icon={WifiOffIcon}
        title="Members need a connection"
        description="You're offline. Connect to see and manage members."
        action={<Button onClick={() => router.refresh()}>Try again</Button>}
      />
    );

  const done = (title: string, id?: string) => {
    toast.add({ title, type: "success" });
    if (id) setHighlight(id);
    setDialog(null);
    router.refresh();
  };

  const onlyOfficers = members.length > 0 && members.every((m) => m.role !== "member" && m.role !== "invited");
  const filtering = Boolean(params.get("q") || (role && role !== "all"));
  const rows = members.slice((page - 1) * PAGE, page * PAGE);

  const menu = (m: Member) => {
    const mine = m.person.id === meId;
    if (!manage && !mine) return null;
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${m.person.name}`} />}
        >
          <EllipsisVerticalIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {m.role === "invited" && manage ? (
            <DropdownMenuItem
              onClick={async () => {
                if (!m.invitationId) return;
                const r = await cancelInvitationAction(campId, committee.id, m.invitationId);
                if (r.ok) done("Invitation cancelled");
                else toast.add({ title: "Couldn't cancel the invitation", description: r.problem.detail, type: "error" });
              }}
            >
              Cancel invitation
            </DropdownMenuItem>
          ) : null}
          {m.role !== "invited" && manage ? (
            <DropdownMenuItem onClick={() => setDialog({ kind: "role", member: m })}>Assign role</DropdownMenuItem>
          ) : null}
          {m.role !== "invited" && manage && !mine ? (
            <DropdownMenuItem variant="destructive" onClick={() => setDialog({ kind: "remove", member: m })}>
              Remove member
            </DropdownMenuItem>
          ) : null}
          {mine && m.role !== "invited" ? (
            <DropdownMenuItem onClick={() => setDialog({ kind: "leave" })}>Leave committee</DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  const roleBadge = (m: Member) => (
    <Badge variant={m.role === "member" ? "outline" : m.role === "invited" ? "secondary" : "default"}>{roleLabels[m.role]}</Badge>
  );
  const nameCell = (m: Member) => (
    <span
      className={cn(
        "-mx-1 inline-block rounded-control px-1 transition-colors motion-reduce:transition-none",
        highlight === m.membershipId && "bg-highlight-soft",
      )}
    >
      <Person p={m.person} />
    </span>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Members</h2>
        {manage ? (
          <span className="inline-flex flex-col items-end gap-1">
            <Button onClick={() => setDialog({ kind: "invite" })} disabled={paused}>
              <UserPlusIcon aria-hidden />
              Invite members
            </Button>
            {paused ? (
              <span className="text-[13px] text-muted-foreground">This committee is paused. Reactivate it to invite members.</span>
            ) : null}
          </span>
        ) : null}
      </div>

      {manage ? (
        <Tabs
          value={tab}
          onValueChange={(t) => router.push(hrefWith(pathname, params, { tab: t === "members" ? null : String(t), page: null }))}
        >
          <TabsList>
            <TabsTrigger value="members">Members</TabsTrigger>
            <TabsTrigger value="requests">
              Requests
              {requests.length ? <span className={tabsCountClassName}>{requests.length}</span> : null}
            </TabsTrigger>
            <TabsTrigger value="history">History</TabsTrigger>
          </TabsList>
        </Tabs>
      ) : null}

      {tab === "members" ? (
        <>
          <div className="flex flex-col gap-3 md:flex-row">
            <InputGroup className="h-11 md:max-w-sm">
              <InputGroupAddon>
                <SearchIcon aria-hidden />
              </InputGroupAddon>
              <InputGroupInput aria-label="Search members" placeholder="Search members" value={q} onChange={(e) => setQ(e.target.value)} />
            </InputGroup>
            <Select
              value={role}
              onValueChange={(r) => router.push(hrefWith(pathname, params, { role: r && r !== "all" ? String(r) : null, page: null }))}
              items={[{ value: "all", label: "All roles" }, ...roleFilter(manage).map((r) => ({ value: r, label: roleLabels[r] }))]}
            >
              <SelectTrigger className="h-11 w-full md:w-48" aria-label="Filter by role">
                <SelectValue placeholder="Choose one" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                {roleFilter(manage).map((r) => (
                  <SelectItem key={r} value={r}>
                    {roleLabels[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {onlyOfficers && !filtering ? (
            <Alert>
              <AlertDescription>Members show here. Only the officers have joined so far.</AlertDescription>
            </Alert>
          ) : null}
          <DataTable
            caption="Committee members"
            columns={[
              { id: "name", header: "Name", cell: nameCell },
              { id: "house", header: "House", cell: (m) => (m.person.houseNumber ? <HouseChip number={m.person.houseNumber} /> : null) },
              { id: "role", header: "Role", cell: roleBadge },
              {
                id: "joined",
                header: "Joined",
                cell: (m) => (m.joinedAt ? <DateText value={m.joinedAt} format="date" timeZone={timeZone} /> : "Invited"),
              },
              { id: "actions", header: "Actions", align: "end", cell: (m) => menu(m) },
            ]}
            rows={rows}
            getRowId={(m) => m.membershipId}
            mobileRow={(m) => (
              <>
                <ItemContent>
                  <ItemTitle>{nameCell(m)}</ItemTitle>
                  <ItemDescription className="flex flex-wrap items-center gap-2">
                    {roleBadge(m)}
                    {m.person.houseNumber ? <HouseChip number={m.person.houseNumber} /> : null}
                  </ItemDescription>
                </ItemContent>
                <ItemActions>{menu(m)}</ItemActions>
              </>
            )}
            page={page}
            pageSize={PAGE}
            total={members.length}
            empty={
              filtering ? (
                <EmptyState icon={SearchIcon} title="No members match your search" description="Try another name." />
              ) : (
                <EmptyState
                  icon={UsersIcon}
                  title="Members show here"
                  description="Only the officers have joined so far."
                  action={manage && !paused ? <Button onClick={() => setDialog({ kind: "invite" })}>Invite members</Button> : undefined}
                />
              )
            }
          />
        </>
      ) : null}

      {tab === "requests" ? (
        requests.length ? (
          <ItemGroup className="rounded-card border bg-card shadow-card">
            {requests.map((r) => (
              <RequestRow
                key={r.id}
                r={r}
                campId={campId}
                committeeId={committee.id}
                timeZone={timeZone}
                onDecline={() => setDialog({ kind: "decline", request: r })}
                onDone={done}
              />
            ))}
          </ItemGroup>
        ) : (
          <EmptyState icon={InboxIcon} title="Requests to join show here" description="There are none waiting." />
        )
      ) : null}

      {tab === "history" ? (
        audit.length ? (
          <HistoryList audit={audit} timeZone={timeZone} />
        ) : (
          <EmptyState icon={InboxIcon} title="Membership changes show here" description="Nothing has changed yet." />
        )
      ) : null}

      {dialog?.kind === "role" ? (
        <RoleDialog
          campId={campId}
          committee={committee}
          member={dialog.member}
          members={members}
          onClose={() => setDialog(null)}
          onDone={done}
        />
      ) : null}
      {dialog?.kind === "remove" ? (
        <RemoveDialog campId={campId} committeeId={committee.id} member={dialog.member} onClose={() => setDialog(null)} onDone={done} />
      ) : null}
      {dialog?.kind === "decline" ? (
        <DeclineDialog campId={campId} committeeId={committee.id} request={dialog.request} onClose={() => setDialog(null)} onDone={done} />
      ) : null}
      {dialog?.kind === "invite" ? (
        <InviteDialog campId={campId} committeeId={committee.id} onClose={() => setDialog(null)} onDone={done} />
      ) : null}
      <LeaveDialog campId={campId} committee={committee} open={dialog?.kind === "leave"} onOpenChange={(o) => !o && setDialog(null)} />
    </div>
  );
}

function HistoryList({ audit, timeZone }: { audit: AuditEntry[]; timeZone: string }) {
  const params = useSearchParams();
  const page = Math.max(1, Number(params.get("page")) || 1);
  const slice = audit.slice((page - 1) * PAGE, page * PAGE);
  return (
    <div className="space-y-3">
      <AuditTimeline
        timeZone={timeZone}
        entries={slice.map((e) => ({
          id: e.id,
          actor: e.actor.name,
          action: auditActionLabels[e.action] ?? e.action,
          at: e.occurredAt,
          reason: e.reason,
          change: e.before || e.after ? [{ field: "Role", from: e.before ?? "None", to: e.after ?? "None" }] : undefined,
        }))}
      />
      <Pager page={page} pageSize={PAGE} total={audit.length} />
    </div>
  );
}

function RequestRow({
  r,
  campId,
  committeeId,
  timeZone,
  onDecline,
  onDone,
}: {
  r: MembershipRequest;
  campId: string;
  committeeId: string;
  timeZone: string;
  onDecline: () => void;
  onDone: (t: string) => void;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const approve = () =>
    start(async () => {
      const res = await decideRequestAction(campId, committeeId, r.id, "approve");
      if (res.ok) onDone("Request approved");
      else {
        toast.add({
          title: res.problem.code === "already_decided" ? "Another manager already decided this request." : "Couldn't approve the request",
          description: res.problem.code === "already_decided" ? undefined : res.problem.detail,
          type: "error",
        });
        router.refresh();
      }
    });
  return (
    <Item className="flex-wrap sm:flex-nowrap">
      <ItemContent>
        <ItemTitle>
          <Person p={r.person} />
        </ItemTitle>
        {r.message ? <p className="text-sm">{r.message}</p> : null}
        <ItemDescription>
          Asked <DateText value={r.createdAt} format="relative" timeZone={timeZone} />
        </ItemDescription>
      </ItemContent>
      <ItemActions className="w-full sm:w-auto">
        <Button onClick={approve} disabled={pending} className="flex-1 sm:flex-none">
          {pending ? <Spinner aria-hidden /> : null}
          Approve
        </Button>
        <Button variant="outline" onClick={onDecline} disabled={pending} className="flex-1 sm:flex-none">
          Decline
        </Button>
      </ItemActions>
    </Item>
  );
}

function RoleDialog({
  campId,
  committee,
  member,
  members,
  onClose,
  onDone,
}: {
  campId: string;
  committee: Committee;
  member: Member;
  members: Member[];
  onClose: () => void;
  onDone: (t: string, id?: string) => void;
}) {
  const router = useRouter();
  const [role, setRole] = useState<CommitteeRole | "">(member.role === "invited" ? "" : member.role);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [confirmHolder, setConfirmHolder] = useState<Member | null>(null);
  const options: CommitteeRole[] = [
    ...(committee.viewer.canAssignChair ? (["chair"] as const) : []),
    "co_chair",
    "secretary",
    "treasurer",
    "member",
  ];
  const send = (replaceExisting: boolean) =>
    start(async () => {
      if (!role) {
        setError("Choose a role.");
        return;
      }
      const r = await assignRoleAction(campId, committee.id, member.membershipId, role, member.version, replaceExisting);
      if (r.ok) return onDone("Role assigned", member.membershipId);
      if (r.problem.code === "role_taken" || r.problem.status === 412) {
        setError("Someone else just assigned this role. Check the updated list and try again.");
        router.refresh();
      } else if (r.problem.code === "last_chair") setError("Assign a new chair before changing this one.");
      else setError(r.problem.detail ?? "We couldn't assign the role. Try again.");
    });
  const submit = () => {
    if (!role) return setError("Choose a role.");
    const holder =
      role !== "member" && role !== "chair" ? members.find((m) => m.role === role && m.membershipId !== member.membershipId) : undefined;
    if (holder) setConfirmHolder(holder);
    else send(false);
  };
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Assign a role to ${member.person.name}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            Assign role
          </Button>
        </>
      }
    >
      {confirmHolder ? (
        <Alert>
          <AlertDescription className="space-y-3">
            <p>
              {confirmHolder.person.name} is the {roleLabels[role || "member"].toLowerCase()} now. Make {member.person.name}{" "}
              {roleLabels[role || "member"].toLowerCase()} instead? {confirmHolder.person.name.split(" ")[0]} becomes a member.
            </p>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => send(true)} disabled={pending}>
                Replace
              </Button>
              <Button size="sm" variant="outline" onClick={() => setConfirmHolder(null)}>
                Keep {confirmHolder.person.name.split(" ")[0]}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : (
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="role-select">Role</FieldLabel>
          <Select
            value={role || null}
            onValueChange={(r) => setRole((r as CommitteeRole) ?? "")}
            items={options.map((o) => ({ value: o, label: roleLabels[o] }))}
          >
            <SelectTrigger id="role-select" className="h-11 w-full" aria-invalid={!!error}>
              <SelectValue placeholder="Choose a role" />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o} value={o}>
                  {roleLabels[o]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!committee.viewer.canAssignChair ? (
            <FieldDescription>Only a camp admin or coordinator in scope can change the chair.</FieldDescription>
          ) : null}
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
      )}
      {confirmHolder && error ? <p className="text-sm text-destructive">{error}</p> : null}
    </ResponsiveDialog>
  );
}

function ReasonDialog({
  title,
  description,
  label,
  min,
  max,
  required,
  error: errorText,
  confirmLabel,
  destructive,
  onClose,
  onSubmit,
}: {
  title: string;
  description?: string;
  label: string;
  min: number;
  max: number;
  required: boolean;
  error: string;
  confirmLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<string | null>;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const submit = () =>
    start(async () => {
      const t = text.trim();
      if ((required && t.length < min) || t.length > max) {
        setError(errorText);
        return;
      }
      setError(await onSubmit(t));
    });
  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={submit} disabled={pending}>
            {pending ? <Spinner aria-hidden /> : null}
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Field data-invalid={!!error}>
        <FieldLabel htmlFor="reason-text">{label}</FieldLabel>
        <Textarea
          placeholder="Add a reason"
          id="reason-text"
          rows={3}
          value={text}
          aria-invalid={!!error}
          onChange={(e) => setText(e.target.value)}
        />
        {error ? <FieldError>{error}</FieldError> : null}
      </Field>
    </ResponsiveDialog>
  );
}

function RemoveDialog({
  campId,
  committeeId,
  member,
  onClose,
  onDone,
}: {
  campId: string;
  committeeId: string;
  member: Member;
  onClose: () => void;
  onDone: (t: string) => void;
}) {
  return (
    <ReasonDialog
      title={`Remove ${member.person.name}?`}
      description="They lose access to the workspace. The reason is kept in the membership history."
      label="Reason for removing"
      min={5}
      max={300}
      required
      error="Give a reason. It's kept in the membership history."
      confirmLabel="Remove member"
      destructive
      onClose={onClose}
      onSubmit={async (reason) => {
        const r = await removeMemberAction(campId, committeeId, member.membershipId, reason);
        if (r.ok) {
          onDone("Member removed");
          return null;
        }
        return r.problem.code === "last_chair"
          ? "Assign a new chair before removing this one."
          : (r.problem.errors?.[0]?.message ?? r.problem.detail ?? "We couldn't remove this member.");
      }}
    />
  );
}

function DeclineDialog({
  campId,
  committeeId,
  request,
  onClose,
  onDone,
}: {
  campId: string;
  committeeId: string;
  request: MembershipRequest;
  onClose: () => void;
  onDone: (t: string) => void;
}) {
  const router = useRouter();
  return (
    <ReasonDialog
      title={`Decline ${request.person.name}'s request?`}
      description="The reason, if you give one, is shown to them."
      label="Reason (optional)"
      min={0}
      max={300}
      required={false}
      error="Use 300 characters or fewer."
      confirmLabel="Decline request"
      onClose={onClose}
      onSubmit={async (reason) => {
        const r = await decideRequestAction(campId, committeeId, request.id, "decline", reason);
        if (r.ok) {
          onDone("Request declined");
          return null;
        }
        if (r.problem.code === "already_decided") {
          toast.add({ title: "Another manager already decided this request.", type: "error" });
          onClose();
          router.refresh();
          return null;
        }
        return r.problem.detail ?? "We couldn't decline the request.";
      }}
    />
  );
}

function InviteDialog({
  campId,
  committeeId,
  onClose,
  onDone,
}: {
  campId: string;
  committeeId: string;
  onClose: () => void;
  onDone: (t: string) => void;
}) {
  const form = useForm<{ personIds: string[] }>({ defaultValues: { personIds: [] } });
  const [people, setPeople] = useState<PersonRef[] | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    void candidatesAction(campId, "", committeeId).then((r) => live && setPeople(r.ok ? r.data : []));
    return () => {
      live = false;
    };
  }, [campId, committeeId]);

  const submit = () =>
    start(async () => {
      const ids = form.getValues("personIds");
      setError(null);
      if (!ids.length) return form.setError("personIds", { message: "Choose at least one person." });
      if (ids.length > 50) return form.setError("personIds", { message: "Invite up to 50 people at a time." });
      if (message.length > 500) return setError("Keep your message under 500 characters.");
      const r = await inviteMembersAction(campId, committeeId, ids, message.trim());
      if (!r.ok) return setError(r.problem.detail ?? "We couldn't send the invitations. Try again.");
      if (r.data.skipped.length) {
        const reason = {
          already_member: "is already a member",
          already_invited: "already has a pending invitation",
          not_eligible: "can't join committees",
        };
        setSkipped(
          `${r.data.skipped.length} ${r.data.skipped.length === 1 ? "person wasn't" : "people weren't"} invited: ${r.data.skipped.map((s) => `${s.name} ${reason[s.reason]}`).join("; ")}.`,
        );
        if (r.data.invited.length) toast.add({ title: "Invitations sent", type: "success" });
        return;
      }
      onDone("Invitations sent");
    });

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Invite members"
      description="They get an invitation to accept. Only verified adult residents can join."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {skipped ? "Close" : "Cancel"}
          </Button>
          <Button onClick={submit} disabled={pending || !people}>
            {pending ? <Spinner aria-hidden /> : null}
            Send invitations
          </Button>
        </>
      }
    >
      <FieldGroup>
        {people ? (
          <PersonField
            name="personIds"
            control={form.control}
            label="People to invite"
            people={people.map((p) => ({ id: p.id, name: p.name, houseNumber: p.houseNumber, avatarUrl: p.avatarUrl ?? undefined }))}
            multiple
            emptyText="No one else to invite"
          />
        ) : (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner aria-hidden /> Loading people
          </p>
        )}
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="invite-msg">Invitation message (optional)</FieldLabel>
          <Textarea
            placeholder="Add a personal note"
            id="invite-msg"
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            aria-invalid={!!error}
          />
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
        {skipped ? (
          <Alert>
            <AlertDescription>{skipped}</AlertDescription>
          </Alert>
        ) : null}
      </FieldGroup>
    </ResponsiveDialog>
  );
}
