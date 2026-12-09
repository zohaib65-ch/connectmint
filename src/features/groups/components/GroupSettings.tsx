"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArchiveIcon, InboxIcon, ShieldCheckIcon, SparklesIcon, Trash2Icon, UserPlusIcon } from "lucide-react";
import { SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { QrCodeCard } from "@/components/shared/media/QrCodeCard";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type {
  Audience,
  GroupCategory,
  GroupDetail,
  GroupMember,
  GroupReport,
  GroupRole,
  InviteLink,
  JoinRequest,
  PostingSettings,
  ReportAction,
} from "@/lib/api/domains/groups/types";
import type { Recipient } from "@/lib/api/domains/messaging/types";
import { RecipientPicker } from "../../messaging/components/RecipientPicker";
import {
  actOnReportAction,
  archiveGroupAction,
  cancelInviteAction,
  decideRequestAction,
  deleteGroupAction,
  inviteToGroupAction,
  leaveGroupAction,
  removeMemberAction,
  resetInviteLinkAction,
  setAiConsentAction,
  setGroupAiAction,
  setMemberRoleAction,
  updateGroupAction,
  updateInviteLinkAction,
} from "../actions";
import {
  AI_CONSENT_COPY,
  audienceLabels,
  GROUP_LIMITS_NOTE,
  postingFields,
  reportCategoryLabels,
  roleLabels,
  slowModeOptions,
  visibilityLabels,
  visibilityOptions,
} from "../labels";
import { settingsSchema, type SettingsValues } from "../schemas";

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  meId: string;
  section: string;
  features: readonly string[];
  group: GroupDetail;
  categories: GroupCategory[];
  members: GroupMember[];
  requests: JoinRequest[] | null;
  invite: InviteLink | null;
  reports: GroupReport[] | null;
};

/** GRP-06: group info and settings. Members see info, notifications and Leave; staff see the admin sections. */
export function GroupSettings(props: Props) {
  const { group, base, section } = props;
  const href = `${base}/groups/${group.id}/settings`;
  const staff = group.canModerate;
  const sections = [
    { id: "general", label: group.isAdmin ? "General" : "About" },
    { id: "members", label: "Members", count: props.members.length },
    ...(staff ? [{ id: "requests", label: "Join requests", count: props.requests?.length || undefined }] : []),
    ...(props.invite ? [{ id: "invites", label: "Invites" }] : []),
    ...(group.isAdmin ? [{ id: "posting", label: "Posting" }] : []),
    ...(staff ? [{ id: "safety", label: "Safety", count: props.reports?.filter((r) => r.status === "open").length || undefined }] : []),
    { id: "ai", label: "AI" },
    { id: "danger", label: group.isAdmin ? "Archive or delete" : "Leave" },
  ];
  const active = sections.some((s) => s.id === section) ? section : "general";
  return (
    <div className="space-y-4">
      <OfflineBanner message="You're offline. Settings are read-only until you reconnect." />
      <NavTabs
        label="Settings sections"
        active={active}
        scroll={false}
        tabs={sections.map((s) => ({
          id: s.id,
          label: s.label,
          count: s.count,
          href: s.id === "general" ? href : `${href}?section=${s.id}`,
        }))}
      />
      {active === "general" ? <General {...props} /> : null}
      {active === "members" ? <Members {...props} /> : null}
      {active === "requests" ? <Requests {...props} /> : null}
      {active === "invites" && props.invite ? <Invites {...props} invite={props.invite} /> : null}
      {active === "posting" ? <Posting {...props} /> : null}
      {active === "safety" ? <Safety {...props} /> : null}
      {active === "ai" ? <Ai {...props} /> : null}
      {active === "danger" ? <Danger {...props} /> : null}
    </div>
  );
}

function General({ campId, group, categories }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [conflict, setConflict] = useState(false);
  const form = useForm<SettingsValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: { name: group.name, description: group.description, categoryId: group.category.id, visibility: group.visibility },
  });
  const submit = form.handleSubmit(async (v) => {
    setConflict(false);
    const r = await updateGroupAction({ campId, groupId: group.id, version: group.version, values: v });
    if (!r.ok) {
      if (r.problem.status === 412) return setConflict(true);
      return toast.add({ title: r.problem.detail ?? "Couldn't save the settings.", type: "error" });
    }
    toast.add({ title: "Settings saved", type: "success" });
    form.reset(v);
    router.refresh();
  });

  if (!group.isAdmin)
    return (
      <SectionCard title="About this group">
        <dl className="grid gap-3 text-sm sm:grid-cols-[160px_1fr]">
          <dt className="text-muted-foreground">Description</dt>
          <dd>{group.description || "No description yet."}</dd>
          <dt className="text-muted-foreground">Category</dt>
          <dd>{group.category.label}</dd>
          <dt className="text-muted-foreground">Who can join</dt>
          <dd>{visibilityLabels[group.visibility]}</dd>
          <dt className="text-muted-foreground">Who can post</dt>
          <dd>{audienceLabels[group.posting.messages]}</dd>
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">{GROUP_LIMITS_NOTE}</p>
      </SectionCard>
    );

  return (
    <SectionCard title="General">
      <form noValidate onSubmit={submit} className="space-y-5">
        {conflict ? (
          <Alert variant="destructive">
            <AlertTitle>Changed elsewhere</AlertTitle>
            <AlertDescription className="flex flex-wrap items-center gap-2">
              Another admin changed these settings. Review the latest values and save again.
              <Button variant="outline" className="h-9" onClick={() => router.refresh()}>
                Load latest
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        <fieldset disabled={!online || group.archived}>
          <FieldGroup>
            <TextField name="name" control={form.control} label="Group name" />
            <TextareaField name="description" control={form.control} label="Description" rows={3} />
            <SelectField
              name="categoryId"
              control={form.control}
              label="Category"
              options={categories.map((c) => ({ value: c.id, label: c.label }))}
            />
            <RadioCardField name="visibility" control={form.control} label="Who can join" options={visibilityOptions} />
          </FieldGroup>
        </fieldset>
        <p className="text-sm text-muted-foreground">{GROUP_LIMITS_NOTE}</p>
        <div className="flex justify-end">
          <SubmitButton
            type="submit"
            className="h-11 w-full sm:w-auto"
            pending={form.formState.isSubmitting}
            disabled={!online || !form.formState.isDirty || group.archived}
          >
            Save changes
          </SubmitButton>
        </div>
      </form>
    </SectionCard>
  );
}

function Members({ campId, group, members: initial, meId, timeZone }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [members, setMembers] = useState(initial);
  const [removing, setRemoving] = useState<GroupMember | null>(null);
  const [ban, setBan] = useState(false);
  const staff = group.canModerate;

  async function changeRole(m: GroupMember, role: GroupRole) {
    const r = await setMemberRoleAction({ campId, groupId: group.id, userId: m.person.id, role });
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't change the role.", type: "error" });
    setMembers((cur) => cur.map((x) => (x.person.id === m.person.id ? { ...x, role } : x)));
    toast.add({ title: `${m.person.name} is now ${roleLabels[role].toLowerCase()}`, type: "success" });
    if (m.person.id === meId) router.refresh();
  }

  const canRemove = (m: GroupMember) => staff && m.person.id !== meId && (group.isAdmin || m.role === "member");

  const columns: DataColumn<GroupMember>[] = [
    {
      id: "name",
      header: "Name",
      sortable: true,
      sortValue: (m) => m.person.name,
      cell: (m) => (
        <span className="flex items-center gap-2">
          <Avatar className="size-8">
            <AvatarFallback className="bg-muted">
              <PersonPlaceholder />
            </AvatarFallback>
          </Avatar>
          {m.person.name}
          {m.person.id === meId ? <span className="text-muted-foreground">(you)</span> : null}
        </span>
      ),
    },
    {
      id: "role",
      header: "Role",
      sortable: true,
      sortValue: (m) => ({ admin: 0, moderator: 1, member: 2 })[m.role],
      cell: (m) =>
        group.isAdmin && online && !group.archived ? (
          <Select value={m.role} onValueChange={(v) => v && v !== m.role && void changeRole(m, v as GroupRole)}>
            <SelectTrigger className="h-9 w-36" aria-label={`Role for ${m.person.name}`}>
              <SelectValue>{roleLabels[m.role]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {(["admin", "moderator", "member"] as const).map((r) => (
                <SelectItem key={r} value={r}>
                  {roleLabels[r]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Badge variant={m.role === "member" ? "outline" : "secondary"}>{roleLabels[m.role]}</Badge>
        ),
    },
    {
      id: "joined",
      header: "Joined",
      sortable: true,
      sortValue: (m) => m.joinedAt,
      hideOnMobile: true,
      cell: (m) => <DateText value={m.joinedAt} format="date" timeZone={timeZone} />,
    },
    {
      id: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "end",
      cell: (m) =>
        canRemove(m) ? (
          <Button variant="ghost" className="h-9 text-destructive" disabled={!online} onClick={() => (setBan(false), setRemoving(m))}>
            Remove
          </Button>
        ) : null,
    },
  ];

  return (
    <>
      <DataTable columns={columns} rows={members} getRowId={(m) => m.person.id} sortMode="client" caption="Group members" />
      <p className="text-sm text-muted-foreground">
        Admins manage settings and roles. Moderators remove messages, handle reports and approve join requests.
      </p>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.person.name ?? ""}?`}
        description="They leave the group and stop getting its messages."
        confirmLabel={ban ? "Remove and block" : "Remove"}
        tone="destructive"
        onConfirm={async () => {
          const r = await removeMemberAction({ campId, groupId: group.id, userId: removing!.person.id, ban });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't remove them.", type: "error" });
            return false;
          }
          setMembers((cur) => cur.filter((x) => x.person.id !== removing!.person.id));
          toast.add({ title: `${removing!.person.name} removed`, type: "success" });
          setRemoving(null);
        }}
      >
        <div className="flex items-center gap-2">
          <Checkbox id="ban-member" checked={ban} onCheckedChange={(c) => setBan(Boolean(c))} />
          <Label htmlFor="ban-member">Don&apos;t let them join again</Label>
        </div>
      </ConfirmDialog>
    </>
  );
}

function Requests({ campId, group, requests: initial, timeZone }: Props) {
  const online = useOnline();
  const [requests, setRequests] = useState(initial ?? []);
  const [busy, setBusy] = useState<string | null>(null);
  if (initial === null) return null;

  async function decide(r: JoinRequest, decision: "approve" | "decline") {
    setBusy(r.id);
    const res = await decideRequestAction({ campId, groupId: group.id, requestId: r.id, decision });
    setBusy(null);
    if (!res.ok) {
      toast.add({ title: res.problem.detail ?? "Couldn't update the request.", type: "error" });
      if (res.problem.code === "already_decided") setRequests((cur) => cur.filter((x) => x.id !== r.id));
      return;
    }
    setRequests((cur) => cur.filter((x) => x.id !== r.id));
    toast.add({ title: decision === "approve" ? `${r.person.name} joined the group` : "Request declined", type: "success" });
  }

  if (requests.length === 0)
    return (
      <EmptyState
        icon={InboxIcon}
        title="No join requests"
        description={
          group.visibility === "private" ? "New requests show here for admins and moderators." : "Only private groups get join requests."
        }
      />
    );

  return (
    <ItemGroup className="divide-y rounded-card border bg-card">
      {requests.map((r) => (
        <Item key={r.id} className="flex-wrap">
          <ItemMedia>
            <Avatar className="size-10">
              <AvatarFallback className="bg-muted">
                <PersonPlaceholder />
              </AvatarFallback>
            </Avatar>
          </ItemMedia>
          <ItemContent>
            <ItemTitle>{r.person.name}</ItemTitle>
            <ItemDescription>
              Asked <DateText value={r.requestedAt} format="relative" timeZone={timeZone} />
            </ItemDescription>
            {r.message ? <p className="mt-1 text-sm">&ldquo;{r.message}&rdquo;</p> : null}
          </ItemContent>
          <ItemActions className="w-full sm:w-auto">
            <Button
              variant="outline"
              className="h-11 flex-1 sm:flex-none"
              disabled={!online || busy === r.id}
              onClick={() => void decide(r, "decline")}
            >
              Decline
            </Button>
            <Button className="h-11 flex-1 sm:flex-none" disabled={!online || busy === r.id} onClick={() => void decide(r, "approve")}>
              Approve
            </Button>
          </ItemActions>
        </Item>
      ))}
    </ItemGroup>
  );
}

const expiryOptions = [
  { value: "never", label: "Never" },
  { value: "1", label: "In 1 day" },
  { value: "7", label: "In 7 days" },
  { value: "30", label: "In 30 days" },
];

function Invites({ campId, group, invite: initial, timeZone }: Props & { invite: InviteLink }) {
  const online = useOnline();
  const [invite, setInvite] = useState(initial);
  const [resetting, setResetting] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [people, setPeople] = useState<Recipient[]>([]);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const staff = group.canModerate;
  const link = typeof window !== "undefined" ? `${window.location.origin}${invite.url}` : invite.url;

  async function patch(input: { enabled?: boolean; expiresAt?: string | null }) {
    const r = await updateInviteLinkAction({ campId, groupId: group.id, ...input });
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't update the link.", type: "error" });
    setInvite(r.data);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        {staff ? (
          <SectionCard title="Invite link">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="link-on">Invite link is on</Label>
                <Switch
                  id="link-on"
                  checked={invite.enabled}
                  disabled={!online || group.archived}
                  onCheckedChange={(v) => void patch({ enabled: v })}
                />
              </div>
              <Field>
                <FieldLabel htmlFor="link-expiry">Link expires</FieldLabel>
                <Select
                  value="keep"
                  onValueChange={(v) => {
                    if (!v || v === "keep") return;
                    void patch({ expiresAt: v === "never" ? null : new Date(Date.now() + Number(v) * 86_400_000).toISOString() });
                  }}
                >
                  <SelectTrigger id="link-expiry" className="h-11 w-full sm:w-56" disabled={!online || !invite.enabled}>
                    <SelectValue>{invite.expiresAt ? "Change expiry" : "Never"}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {expiryOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldDescription>
                  {invite.expiresAt ? (
                    <>
                      Expires <DateText value={invite.expiresAt} format="datetime" timeZone={timeZone} />.{" "}
                    </>
                  ) : null}
                  Used {invite.uses} {invite.uses === 1 ? "time" : "times"}.
                </FieldDescription>
              </Field>
              <Button variant="outline" className="h-11" disabled={!online} onClick={() => setResetting(true)}>
                Reset link
              </Button>
            </div>
          </SectionCard>
        ) : null}
        {staff ? (
          <SectionCard
            title={`Invited (${invite.invites.length})`}
            action={
              <Button
                variant="outline"
                className="h-11"
                disabled={!online || group.archived}
                onClick={() => (setPeople([]), setInviteError(null), setInviting(true))}
              >
                <UserPlusIcon aria-hidden />
                Invite people
              </Button>
            }
          >
            {invite.invites.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending invitations.</p>
            ) : (
              <ItemGroup className="divide-y">
                {invite.invites.map((i) => (
                  <Item key={i.id} size="sm" className="px-0">
                    <ItemContent>
                      <ItemTitle>{i.person.name}</ItemTitle>
                      <ItemDescription>
                        Invited <DateText value={i.invitedAt} format="relative" timeZone={timeZone} />
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Button
                        variant="ghost"
                        className="h-11"
                        disabled={!online}
                        onClick={async () => {
                          const r = await cancelInviteAction({ campId, groupId: group.id, inviteId: i.id });
                          if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't cancel it.", type: "error" });
                          setInvite(r.data);
                        }}
                      >
                        Cancel invite
                      </Button>
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            )}
          </SectionCard>
        ) : null}
      </div>
      {invite.enabled ? (
        <QrCodeCard
          imageUrl={invite.qrImageUrl}
          value={link}
          title="Scan to join"
          description="Anyone in the camp who scans this can join."
        />
      ) : (
        <Alert>
          <AlertDescription>The invite link is off. People can&apos;t join with the old link or QR code.</AlertDescription>
        </Alert>
      )}
      <ConfirmDialog
        open={resetting}
        onOpenChange={setResetting}
        title="Reset the invite link?"
        description="The old link and QR code stop working straight away. Share the new one with anyone who still needs it."
        confirmLabel="Reset link"
        tone="destructive"
        onConfirm={async () => {
          const r = await resetInviteLinkAction({ campId, groupId: group.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't reset the link.", type: "error" });
            return false;
          }
          setInvite(r.data);
          toast.add({ title: "New invite link ready", type: "success" });
        }}
      />
      <ResponsiveDialog
        open={inviting}
        onOpenChange={setInviting}
        title="Invite people"
        description="They get an invitation and choose whether to join."
        footer={
          <>
            <Button variant="outline" className="h-11" onClick={() => setInviting(false)}>
              Cancel
            </Button>
            <Button
              className="h-11"
              disabled={!people.length || !online}
              onClick={async () => {
                const r = await inviteToGroupAction({ campId, groupId: group.id, userIds: people.map((p) => p.id) });
                if (!r.ok) return setInviteError(r.problem.detail ?? "Couldn't send the invitations.");
                setInvite(r.data);
                setInviting(false);
                toast.add({ title: "Invitations sent", type: "success" });
              }}
            >
              Send invitations
            </Button>
          </>
        }
      >
        <Field data-invalid={Boolean(inviteError)}>
          <FieldLabel htmlFor="invite-people">People</FieldLabel>
          <RecipientPicker
            campId={campId}
            id="invite-people"
            value={people}
            onChange={(v) => (setPeople(v), setInviteError(null))}
            invalid={Boolean(inviteError)}
          />
          <FieldDescription>{inviteError ?? "Only verified adult residents can join groups."}</FieldDescription>
        </Field>
      </ResponsiveDialog>
    </div>
  );
}

function Posting({ campId, group }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [posting, setPosting] = useState<PostingSettings>(group.posting);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(posting) !== JSON.stringify(group.posting);
  return (
    <SectionCard title="Posting">
      <div className="space-y-5">
        {postingFields.map((f) => (
          <Field key={f.key}>
            <FieldLabel htmlFor={`posting-${f.key}`}>{f.label}</FieldLabel>
            <Select value={posting[f.key]} onValueChange={(v) => v && setPosting((p) => ({ ...p, [f.key]: v as Audience }))}>
              <SelectTrigger id={`posting-${f.key}`} className="h-11 w-full sm:w-72" disabled={!online || group.archived}>
                <SelectValue>{audienceLabels[posting[f.key]]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(["all", "staff"] as const).map((a) => (
                  <SelectItem key={a} value={a}>
                    {audienceLabels[a]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ))}
        <Field>
          <FieldLabel htmlFor="slow-mode">Slow mode</FieldLabel>
          <Select
            value={String(posting.slowMode)}
            onValueChange={(v) => v && setPosting((p) => ({ ...p, slowMode: Number(v) as PostingSettings["slowMode"] }))}
          >
            <SelectTrigger id="slow-mode" className="h-11 w-full sm:w-72" disabled={!online || group.archived}>
              <SelectValue>{slowModeOptions.find((o) => o.value === String(posting.slowMode))?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {slowModeOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>
            Members wait this long between messages. Admins and moderators aren&apos;t limited. Spam throttling is always on.
          </FieldDescription>
        </Field>
        <div className="flex justify-end">
          <SubmitButton
            className="h-11 w-full sm:w-auto"
            pending={saving}
            disabled={!online || !dirty}
            onClick={async () => {
              setSaving(true);
              const r = await updateGroupAction({ campId, groupId: group.id, version: group.version, values: { posting } });
              setSaving(false);
              if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't save posting settings.", type: "error" });
              toast.add({ title: "Posting settings saved", type: "success" });
              router.refresh();
            }}
          >
            Save posting settings
          </SubmitButton>
        </div>
      </div>
    </SectionCard>
  );
}

const reportActions: { value: ReportAction; label: string; needsNote?: boolean; destructive?: boolean }[] = [
  { value: "remove_message", label: "Remove message", destructive: true },
  { value: "warn", label: "Warn the member", needsNote: true },
  { value: "remove_member", label: "Remove the member", destructive: true },
  { value: "escalate", label: "Send to camp moderators", needsNote: true },
  { value: "dismiss", label: "Dismiss" },
];

function Safety({ campId, group, reports: initial, timeZone }: Props) {
  const online = useOnline();
  const [reports, setReports] = useState(initial ?? []);
  const [acting, setActing] = useState<{ report: GroupReport; action: ReportAction } | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  if (initial === null) return null;
  const open = reports.filter((r) => r.status === "open");
  const closed = reports.filter((r) => r.status === "closed");

  return (
    <div className="space-y-4">
      <Alert>
        <ShieldCheckIcon aria-hidden />
        <AlertTitle>You see only what members report</AlertTitle>
        <AlertDescription>
          Group moderators can&apos;t read private messages. Reports about a child&apos;s safety skip this queue and go straight to the
          camp&apos;s safeguarding team.
        </AlertDescription>
      </Alert>
      {open.length === 0 ? (
        <EmptyState
          icon={ShieldCheckIcon}
          title="No open reports"
          description="When a member reports a message, it shows here with the context they chose to include."
        />
      ) : (
        <ul className="space-y-3">
          {open.map((r) => (
            <li key={r.id} className="space-y-3 rounded-card border bg-card p-4 shadow-card">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="destructive">{reportCategoryLabels[r.category]}</Badge>
                <span className="text-sm text-muted-foreground">
                  Reported <DateText value={r.reportedAt} format="relative" timeZone={timeZone} />
                </span>
              </div>
              {r.context.length ? (
                <details className="rounded-control bg-muted p-2 text-sm">
                  <summary className="cursor-pointer text-muted-foreground">Earlier messages ({r.context.length})</summary>
                  <ul className="mt-2 space-y-1">
                    {r.context.map((c, i) => (
                      <li key={i}>
                        <span className="font-medium">{c.author.name}:</span> {c.body}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
              <blockquote className="border-s-4 border-destructive ps-3 text-sm">
                <p className="font-medium">{r.message.author.name}</p>
                <p>{r.message.body}</p>
              </blockquote>
              <div className="flex flex-wrap gap-2">
                {reportActions.map((a) => (
                  <Button
                    key={a.value}
                    variant={a.destructive ? "destructive" : "outline"}
                    className="h-11"
                    disabled={!online}
                    onClick={() => (setNote(""), setNoteError(null), setActing({ report: r, action: a.value }))}
                  >
                    {a.label}
                  </Button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {closed.length ? (
        <SectionCard title={`Handled (${closed.length})`}>
          <ul className="divide-y text-sm">
            {closed.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2">
                <StatusBadge status="closed" />
                <span className="flex-1">{reportCategoryLabels[r.category]}</span>
                <span className="text-muted-foreground">{r.outcome}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
      <ResponsiveDialog
        open={acting !== null}
        onOpenChange={(o) => !o && setActing(null)}
        title={reportActions.find((a) => a.value === acting?.action)?.label ?? ""}
        description={
          acting?.action === "escalate"
            ? "Camp moderators get the report and your note."
            : acting?.action === "warn"
              ? "The member sees your note. They aren't told who reported them."
              : "This closes the report."
        }
        footer={
          <>
            <Button variant="outline" className="h-11" onClick={() => setActing(null)}>
              Cancel
            </Button>
            <Button
              className="h-11"
              variant={reportActions.find((a) => a.value === acting?.action)?.destructive ? "destructive" : "default"}
              onClick={async () => {
                if (!acting) return;
                const needsNote = reportActions.find((a) => a.value === acting.action)?.needsNote;
                if (needsNote && !note.trim()) return setNoteError("Add a note so the member or camp moderators understand why.");
                const r = await actOnReportAction({
                  campId,
                  groupId: group.id,
                  reportId: acting.report.id,
                  action: acting.action,
                  note: note.trim() || undefined,
                });
                if (!r.ok) {
                  toast.add({ title: r.problem.detail ?? "Couldn't act on the report.", type: "error" });
                  if (r.problem.code === "already_decided") {
                    setReports((cur) =>
                      cur.map((x) => (x.id === acting.report.id ? { ...x, status: "closed", outcome: "Handled by another moderator" } : x)),
                    );
                    setActing(null);
                  }
                  return;
                }
                const label = reportActions.find((a) => a.value === acting.action)!.label;
                setReports((cur) => cur.map((x) => (x.id === acting.report.id ? { ...x, status: "closed", outcome: label } : x)));
                toast.add({ title: "Report handled", type: "success" });
                setActing(null);
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <Field data-invalid={Boolean(noteError)}>
          <FieldLabel htmlFor="report-note">
            Note{reportActions.find((a) => a.value === acting?.action)?.needsNote ? "" : " (optional)"}
          </FieldLabel>
          <Textarea
            placeholder="Add a note"
            id="report-note"
            rows={3}
            value={note}
            onChange={(e) => (setNote(e.target.value), setNoteError(null))}
            className="text-base md:text-sm"
          />
          {noteError ? <FieldDescription className="text-destructive">{noteError}</FieldDescription> : null}
        </Field>
      </ResponsiveDialog>
    </div>
  );
}

function Ai({ campId, base, group, features }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  return (
    <SectionCard title="AI help">
      <PlanGate feature="ai" featureName="AI help" features={features} isAdmin={group.isAdmin} billingHref={`${base}/admin/billing`}>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{AI_CONSENT_COPY}</p>
          {group.isAdmin ? (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="ai-on">Turn on AI help for this group</Label>
              <Switch
                id="ai-on"
                checked={group.ai.enabled}
                disabled={!online || busy}
                onCheckedChange={async (v) => {
                  setBusy(true);
                  const r = await setGroupAiAction({ campId, groupId: group.id, enabled: v });
                  setBusy(false);
                  if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't change AI help.", type: "error" });
                  router.refresh();
                }}
              />
            </div>
          ) : null}
          <p className="text-sm">
            {group.ai.consentCount} of {group.ai.memberCount} members agreed.
          </p>
          {group.ai.enabled ? (
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="ai-consent">Use my messages for AI help</Label>
              <Switch
                id="ai-consent"
                checked={group.ai.myConsent}
                disabled={!online || busy}
                onCheckedChange={async (v) => {
                  setBusy(true);
                  const r = await setAiConsentAction({ campId, groupId: group.id, consent: v });
                  setBusy(false);
                  if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't save your choice.", type: "error" });
                  router.refresh();
                }}
              />
            </div>
          ) : (
            <EmptyState
              icon={SparklesIcon}
              title="AI help is off"
              description={group.isAdmin ? "Turn it on above. Each member still chooses for themselves." : "A group admin can turn it on."}
            />
          )}
        </div>
      </PlanGate>
    </SectionCard>
  );
}

function Danger({ campId, base, group }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [dialog, setDialog] = useState<"leave" | "archive" | "delete" | null>(null);
  return (
    <div className="space-y-4">
      <SectionCard title="Leave group">
        <p className="mb-3 text-sm text-muted-foreground">You stop getting messages. You can rejoin later if the group allows it.</p>
        <Button variant="outline" className="h-11" disabled={!online} onClick={() => setDialog("leave")}>
          Leave group
        </Button>
      </SectionCard>
      {group.isAdmin ? (
        <>
          <SectionCard title={group.archived ? "Restore group" : "Archive group"}>
            <p className="mb-3 text-sm text-muted-foreground">
              {group.archived
                ? "Members can post again and the group shows in Discover."
                : "Members can still read everything, but no one can post and new people can't join."}
            </p>
            <Button variant="outline" className="h-11" disabled={!online} onClick={() => setDialog("archive")}>
              <ArchiveIcon aria-hidden />
              {group.archived ? "Restore group" : "Archive group"}
            </Button>
          </SectionCard>
          <SectionCard title="Delete group">
            <p className="mb-3 text-sm text-muted-foreground">
              Deletes the group, its messages, plans and files for everyone. This can&apos;t be undone.
            </p>
            <Button variant="destructive" className="h-11" disabled={!online} onClick={() => setDialog("delete")}>
              <Trash2Icon aria-hidden />
              Delete group
            </Button>
          </SectionCard>
        </>
      ) : null}
      <ConfirmDialog
        open={dialog === "leave"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Leave ${group.name}?`}
        description={group.visibility === "public" ? "You can rejoin at any time." : "You'll need an invite or approval to come back."}
        confirmLabel="Leave"
        tone="destructive"
        onConfirm={async () => {
          const r = await leaveGroupAction({ campId, groupId: group.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't leave the group.", type: "error" });
            return false;
          }
          toast.add({ title: `You left ${group.name}`, type: "success" });
          router.push(`${base}/groups`);
        }}
      />
      <ConfirmDialog
        open={dialog === "archive"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={group.archived ? "Restore this group?" : "Archive this group?"}
        description={group.archived ? "Members can post again." : "Members keep read access. You can restore it later."}
        confirmLabel={group.archived ? "Restore" : "Archive"}
        onConfirm={async () => {
          const r = await archiveGroupAction({ campId, groupId: group.id, archived: !group.archived });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't change the group.", type: "error" });
            return false;
          }
          toast.add({ title: group.archived ? "Group restored" : "Group archived", type: "success" });
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(o) => !o && setDialog(null)}
        title={`Delete ${group.name}?`}
        description="Everything in the group is deleted for everyone. This can't be undone."
        confirmLabel="Delete group"
        tone="destructive"
        requireText={group.name}
        onConfirm={async () => {
          const r = await deleteGroupAction({ campId, groupId: group.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't delete the group.", type: "error" });
            return false;
          }
          toast.add({ title: "Group deleted", type: "success" });
          router.push(`${base}/groups`);
        }}
      />
    </div>
  );
}
