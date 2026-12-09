"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftIcon, MegaphoneIcon, MoreVerticalIcon, PlusIcon } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { ComboboxField, RadioCardField } from "@/components/forms/fields-choice";
import { SelectField } from "@/components/forms/fields";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldGroup } from "@/components/ui/field";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Announcement, Channel, ChannelList } from "@/lib/api/domains/messaging/types";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";
import { cn } from "@/lib/utils";
import { channelMembershipAction, createChannelAction, updateChannelAction } from "../actions";
import { audienceOptions, postingOptions, roleOptions } from "../labels";
import { channelSchema, type ChannelValues } from "../schemas";

type Option = { value: string; label: string };

/** MSG-04: channels that include the viewer, optional ones to join, and the latest announcements. */
export function ChannelsScreen({
  campId,
  base,
  timeZone,
  channels,
  announcements,
  committees,
  households,
}: {
  campId: string;
  base: string;
  timeZone: string;
  channels: ChannelList;
  announcements: Announcement[];
  committees: Option[];
  households: Option[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Channel | null>(null);
  const [leaving, setLeaving] = useState<Channel | null>(null);
  const [archiving, setArchiving] = useState<Channel | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useRealtime("user:notifications", (event) => {
    if (event.type === "announcement.created") router.refresh();
  });

  async function join(c: Channel) {
    setBusy(c.id);
    const r = await channelMembershipAction({ campId, channelId: c.id, joined: true });
    setBusy(null);
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't join the channel.", type: "error" });
    toast.add({ title: "Channel joined", type: "success" });
    router.refresh();
  }

  const row = (c: Channel) => (
    <li key={c.id} className="flex items-center">
      <Item render={<Link href={`${base}/${c.conversationId}`} />} className="min-w-0 flex-1 rounded-none px-4 py-3">
        <ItemMedia>
          <span className="flex size-10 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <MegaphoneIcon aria-hidden className="size-5" />
          </span>
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="w-full">
            <span className={cn("truncate", c.unread > 0 && "font-semibold")}>{c.name}</span>
            {c.required ? <StatusBadge status="active" label="Required" size="sm" /> : null}
            {c.archived ? <StatusBadge status="closed" label="Archived" size="sm" /> : null}
            {c.unread > 0 ? (
              <Badge className="ms-auto h-5 min-w-5 px-1 tabular">
                <span className="sr-only">Unread: </span>
                {c.unread}
              </Badge>
            ) : null}
          </ItemTitle>
          {c.description ? <ItemDescription className="truncate">{c.description}</ItemDescription> : null}
          <ItemDescription className="text-xs">
            {c.audience.label} · {c.postingLabel}
          </ItemDescription>
        </ItemContent>
      </Item>
      <ItemActions className="pe-2">
        {!c.joined ? (
          <Button className="h-11" disabled={!online || busy === c.id} onClick={() => void join(c)} aria-busy={busy === c.id}>
            Join channel
          </Button>
        ) : null}
        {(c.joined && !c.required && !c.archived) || channels.canManage ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${c.name}`} disabled={!online} />}>
              <MoreVerticalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {c.joined && !c.required ? <DropdownMenuItem onClick={() => setLeaving(c)}>Leave channel</DropdownMenuItem> : null}
              {channels.canManage && !c.archived ? (
                <>
                  <DropdownMenuItem onClick={() => setEditing(c)}>Edit channel</DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onClick={() => setArchiving(c)}>
                    Archive channel
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </ItemActions>
    </li>
  );

  return (
    <div className="space-y-5 p-4">
      <OfflineBanner message="You're offline. Connect to change your channels." />
      <div className="flex items-center gap-2">
        <ButtonLink href={base} variant="ghost" size="icon" className="size-11 lg:hidden" aria-label="Back to messages">
          <ArrowLeftIcon aria-hidden />
        </ButtonLink>
        <h1 className="me-auto text-xl">Channels</h1>
        {channels.canManage ? (
          <Button className="h-11" disabled={!online} onClick={() => setCreating(true)}>
            <PlusIcon aria-hidden />
            New channel
          </Button>
        ) : null}
      </div>

      <SectionCard title="Latest announcements">
        {announcements.length === 0 ? (
          <p className="text-sm text-muted-foreground">Official announcements show here. Nothing has been announced yet.</p>
        ) : (
          <ul className="divide-y">
            {announcements.map((a) => (
              <li key={a.messageId}>
                <Link
                  href={`${base}/${a.conversationId}?around=${a.messageId}`}
                  className={cn("block border-l-4 py-3 ps-3 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none", a.urgent ? "border-destructive" : "border-info")}
                >
                  <span className="flex items-center gap-2 text-sm font-medium">
                    {a.urgent ? <StatusBadge status="overdue" label="Urgent" size="sm" /> : <StatusBadge status="published" label="Official" size="sm" />}
                    {a.channelName}
                    <span className="ms-auto text-xs font-normal text-muted-foreground">
                      <DateText value={a.sentAt} format="relative" timeZone={timeZone} />
                    </span>
                  </span>
                  <span className="mt-1 line-clamp-2 block text-sm text-muted-foreground">{a.body}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine" className="min-h-9">
            My channels
          </TabsTrigger>
          <TabsTrigger value="more" className="min-h-9">
            More channels
          </TabsTrigger>
        </TabsList>
        <TabsContent value="mine">
          {channels.mine.length ? (
            <ul className="divide-y rounded-card border bg-card">{channels.mine.map(row)}</ul>
          ) : (
            <EmptyState icon={MegaphoneIcon} title="No channels yet" description="Camp channels you follow show here. None include you yet. Browse more channels." />
          )}
        </TabsContent>
        <TabsContent value="more">
          {channels.more.length ? (
            <ul className="divide-y rounded-card border bg-card">{channels.more.map(row)}</ul>
          ) : (
            <EmptyState icon={MegaphoneIcon} title="Nothing else to join" description="There are no other channels open to you." />
          )}
        </TabsContent>
      </Tabs>

      <ChannelDialog
        open={creating || editing !== null}
        onOpenChange={(o) => {
          if (!o) {
            setCreating(false);
            setEditing(null);
          }
        }}
        campId={campId}
        channel={editing}
        committees={committees}
        households={households}
        scopeLabel={channels.scopeLabel}
        onDone={() => router.refresh()}
      />
      <ConfirmDialog
        open={leaving !== null}
        onOpenChange={(o) => !o && setLeaving(null)}
        title={`Leave ${leaving?.name ?? ""}?`}
        description="You can join again from More channels."
        confirmLabel="Leave"
        tone="destructive"
        onConfirm={async () => {
          const r = await channelMembershipAction({ campId, channelId: leaving!.id, joined: false });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't leave the channel.", type: "error" });
            return false;
          }
          toast.add({ title: `You left ${leaving!.name}`, type: "success" });
          setLeaving(null);
          router.refresh();
        }}
      />
      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={(o) => !o && setArchiving(null)}
        title={`Archive ${archiving?.name ?? ""}?`}
        description="Members keep the history but nobody can post."
        confirmLabel="Archive"
        tone="destructive"
        onConfirm={async () => {
          const r = await updateChannelAction({ campId, channelId: archiving!.id, version: archiving!.version, archived: true });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't archive the channel.", type: "error" });
            return false;
          }
          toast.add({ title: "Channel archived", type: "success" });
          setArchiving(null);
          router.refresh();
        }}
      />
    </div>
  );
}

function ChannelDialog({
  open,
  onOpenChange,
  campId,
  channel,
  committees,
  households,
  scopeLabel,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  campId: string;
  channel: Channel | null;
  committees: Option[];
  households: Option[];
  scopeLabel?: string;
  onDone: () => void;
}) {
  const defaults: ChannelValues = channel
    ? {
        name: channel.name,
        description: channel.description ?? "",
        audience: channel.audience.kind,
        committeeId: channel.audience.committeeId,
        householdIds: channel.audience.householdIds ?? [],
        role: channel.audience.role,
        posting: channel.posting,
        required: channel.required,
      }
    : { name: "", description: "", audience: undefined as unknown as ChannelValues["audience"], householdIds: [], posting: undefined as unknown as ChannelValues["posting"], required: false };
  const form = useForm<ChannelValues>({ resolver: zodResolver(channelSchema), values: defaults });
  const audience = useWatch({ control: form.control, name: "audience" });
  const [formError, setFormError] = useState<string | null>(null);

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    const r = channel
      ? await updateChannelAction({ campId, channelId: channel.id, version: channel.version, values })
      : await createChannelAction({ campId, values });
    if (!r.ok) {
      if (r.problem.code === "duplicate") form.setError("name", { message: `A channel called '${values.name}' already exists.` });
      else if (r.problem.code === "out_of_scope") form.setError("audience", { message: r.problem.detail ?? "That audience is outside your area." });
      else setFormError(r.problem.detail ?? "Couldn't save the channel.");
      return;
    }
    toast.add({ title: channel ? "Channel updated" : "Channel created", type: "success" });
    onOpenChange(false);
    onDone();
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={channel ? "Edit channel" : "New channel"}
      description={scopeLabel ? `You can create channels for ${scopeLabel} only.` : undefined}
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton form="channel-form" type="submit" className="h-11" pending={form.formState.isSubmitting}>
            {channel ? "Save changes" : "Create channel"}
          </SubmitButton>
        </>
      }
    >
      <form id="channel-form" noValidate onSubmit={submit}>
        <FieldGroup>
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          <TextField name="name" control={form.control} label="Name" />
          <TextareaField name="description" control={form.control} label="Description (optional)" rows={3} />
          {channel ? null : (
            <>
              <RadioCardField name="audience" control={form.control} label="Who is it for?" options={audienceOptions.map((o) => ({ value: o.value, title: o.label, description: o.description }))} />
              {audience === "committee" ? <SelectField name="committeeId" control={form.control} label="Committee" options={committees} /> : null}
              {audience === "households" ? <ComboboxField name="householdIds" control={form.control} label="Households" options={households} multiple /> : null}
              {audience === "role" ? <SelectField name="role" control={form.control} label="Role" options={roleOptions} /> : null}
            </>
          )}
          <RadioCardField name="posting" control={form.control} label="Who can post" options={postingOptions.map((o) => ({ value: o.value, title: o.label, description: o.description }))} />
          <SwitchField name="required" control={form.control} label="Required channel" description="Members can't leave a required channel." />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}
