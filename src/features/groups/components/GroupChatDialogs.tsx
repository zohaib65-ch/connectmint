"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { useEffect, useState } from "react";
import Image from "next/image";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarClockIcon, ListTodoIcon, PlusIcon, SparklesIcon, Trash2Icon, VoteIcon } from "lucide-react";
import { CheckboxField, SwitchField, TextareaField, TextField } from "@/components/forms/fields";
import { DateField, TimeField } from "@/components/forms/fields-advanced";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { ConsentGate } from "@/components/shared/gating/ConsentGate";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useIsMobile } from "@/hooks/use-mobile";
import type {
  AiSuggestion,
  AiSummary,
  GroupDetail,
  GroupMember,
  PollInput,
  ScheduledMessage,
  StickerPack,
} from "@/lib/api/domains/groups/types";
import { addDaysToLocalDate, localDateInZone, zonedToUtc } from "@/lib/format/date";
import {
  aiSuggestionAction,
  aiSummaryAction,
  cancelScheduledAction,
  createPollAction,
  scheduledAction,
  scheduleMessageAction,
  setAiConsentAction,
  updateScheduledAction,
} from "../actions";
import { AI_CONSENT_COPY, roleLabels } from "../labels";
import { pollSchema, scheduleSchema, type PollValues, type ScheduleValues } from "../schemas";

type Ctx = { campId: string; groupId: string; timeZone: string; online: boolean };

const tooSoon = (iso: string) => new Date(iso).getTime() < Date.now() + 5 * 60_000;

// ---- Poll composer ----
export function PollComposerDialog({
  open,
  onOpenChange,
  ctx,
  initial,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  ctx: Ctx;
  initial?: PollInput;
  onCreated: () => void;
}) {
  const today = localDateInZone(new Date(), ctx.timeZone);
  const form = useForm<PollValues>({
    resolver: zodResolver(pollSchema),
    values: {
      question: initial?.question ?? "",
      options: (initial?.options ?? ["", ""]).map((label) => ({ label })),
      multiple: initial?.multiple ?? false,
      anonymous: initial?.anonymous ?? false,
      allowChange: initial?.allowChange ?? true,
      hasDeadline: false,
      closesDate: addDaysToLocalDate(today, 2),
      closesTime: "20:00",
    },
  });
  const options = useFieldArray({ control: form.control, name: "options" });
  const hasDeadline = useWatch({ control: form.control, name: "hasDeadline" });
  const [error, setError] = useState<string | null>(null);

  const submit = form.handleSubmit(async (v) => {
    setError(null);
    const closesAt = v.hasDeadline && v.closesDate && v.closesTime ? zonedToUtc(v.closesDate, v.closesTime, ctx.timeZone) : undefined;
    if (closesAt && tooSoon(closesAt)) return form.setError("closesDate", { message: "Choose a time at least 5 minutes from now." });
    const r = await createPollAction({
      campId: ctx.campId,
      groupId: ctx.groupId,
      poll: {
        question: v.question,
        options: v.options.map((o) => o.label.trim()).filter(Boolean),
        multiple: v.multiple,
        anonymous: v.anonymous,
        allowChange: v.allowChange,
        closesAt,
      },
    });
    if (!r.ok) return setError(r.problem.detail ?? "Couldn't post the poll. Try again.");
    toast.add({ title: "Poll posted", type: "success" });
    onOpenChange(false);
    onCreated();
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Create a poll"
      description="The poll is posted in the chat. Everyone in the group can vote."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton className="h-11" pending={form.formState.isSubmitting} disabled={!ctx.online} onClick={() => void submit()}>
            Post poll
          </SubmitButton>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextField name="question" control={form.control} label="Question" placeholder="Which day suits everyone?" />
          <FieldSet data-invalid={Boolean(form.formState.errors.options)}>
            <FieldLegend variant="label">Options</FieldLegend>
            {options.fields.map((f, i) => (
              <div key={f.id} className="flex gap-2">
                <Input
                  placeholder={`Option ${i + 1}`}
                  aria-label={`Option ${i + 1}`}
                  {...form.register(`options.${i}.label`)}
                  className="h-11 text-base md:text-sm"
                />
                {options.fields.length > 2 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="size-11"
                    aria-label={`Remove option ${i + 1}`}
                    onClick={() => options.remove(i)}
                  >
                    <Trash2Icon aria-hidden />
                  </Button>
                ) : null}
              </div>
            ))}
            {form.formState.errors.options ? (
              <FieldError errors={[form.formState.errors.options.root ?? form.formState.errors.options]} />
            ) : null}
            {options.fields.length < 10 ? (
              <Button type="button" variant="outline" className="h-11 w-fit" onClick={() => options.append({ label: "" })}>
                <PlusIcon aria-hidden />
                Add option
              </Button>
            ) : null}
          </FieldSet>
          <CheckboxField name="multiple" control={form.control} label="Allow more than one answer" />
          <CheckboxField
            name="anonymous"
            control={form.control}
            label="Anonymous"
            description="Results show counts only. No one sees who voted for what."
          />
          <CheckboxField name="allowChange" control={form.control} label="Let people change their vote" />
          <SwitchField name="hasDeadline" control={form.control} label="Close the poll automatically" />
          {hasDeadline ? (
            <div className="grid gap-4 sm:grid-cols-2">
              <DateField
                name="closesDate"
                control={form.control}
                label="Closes on"
                disabled={(d) => localDateInZone(d, ctx.timeZone) < today}
              />
              <TimeField name="closesTime" control={form.control} label="At" />
            </div>
          ) : null}
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

// ---- Schedule a message ----
export function ScheduleDialog({
  open,
  onOpenChange,
  ctx,
  canAnnounce,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  ctx: Ctx;
  canAnnounce: boolean;
  editing?: ScheduledMessage | null;
  onSaved: () => void;
}) {
  const today = localDateInZone(new Date(), ctx.timeZone);
  const editLocal = editing ? localDateInZone(editing.sendAt, ctx.timeZone) : undefined;
  const editTime = editing
    ? new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ctx.timeZone }).format(
        new Date(editing.sendAt),
      )
    : undefined;
  const form = useForm<ScheduleValues>({
    resolver: zodResolver(scheduleSchema),
    values: {
      body: editing?.body ?? "",
      date: editLocal ?? addDaysToLocalDate(today, 1),
      time: editTime ?? "09:00",
      announcement: editing?.announcement ?? false,
    },
  });
  const [error, setError] = useState<string | null>(null);

  const submit = form.handleSubmit(async (v) => {
    setError(null);
    const sendAt = zonedToUtc(v.date, v.time, ctx.timeZone);
    const r = editing
      ? await updateScheduledAction({ campId: ctx.campId, groupId: ctx.groupId, id: editing.id, body: v.body, sendAt })
      : await scheduleMessageAction({
          campId: ctx.campId,
          groupId: ctx.groupId,
          body: v.body,
          sendAt,
          announcement: canAnnounce && v.announcement,
        });
    if (!r.ok) {
      const fieldErr = r.problem.errors?.find((e) => e.field === "sendAt");
      if (fieldErr || r.problem.status === 422)
        return form.setError("date", { message: fieldErr?.message ?? r.problem.detail ?? "Check the time." });
      return setError(r.problem.detail ?? "Couldn't schedule the message.");
    }
    toast.add({ title: editing ? "Scheduled message updated" : "Message scheduled", type: "success" });
    onOpenChange(false);
    onSaved();
  });

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit scheduled message" : "Schedule a message"}
      description="It's posted in your name at the time you choose (camp time). Between 5 minutes and 30 days from now."
      footer={
        <>
          <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <SubmitButton className="h-11" pending={form.formState.isSubmitting} disabled={!ctx.online} onClick={() => void submit()}>
            {editing ? "Save" : "Schedule"}
          </SubmitButton>
        </>
      }
    >
      <form noValidate onSubmit={submit} className="space-y-4">
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        <FieldGroup>
          <TextareaField name="body" control={form.control} label="Message" rows={4} />
          <div className="grid gap-4 sm:grid-cols-2">
            <DateField
              name="date"
              control={form.control}
              label="Date"
              disabled={(d) => localDateInZone(d, ctx.timeZone) < today || localDateInZone(d, ctx.timeZone) > addDaysToLocalDate(today, 30)}
            />
            <TimeField name="time" control={form.control} label="Time" />
          </div>
          {canAnnounce && !editing ? (
            <SwitchField
              name="announcement"
              control={form.control}
              label="Post as a group announcement"
              description="Shown highlighted and pinned at the top of the chat."
            />
          ) : null}
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}

export function ScheduledSheet({
  open,
  onOpenChange,
  ctx,
  onEdit,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  ctx: Ctx;
  onEdit: (m: ScheduledMessage) => void;
}) {
  const mobile = useIsMobile();
  const [items, setItems] = useState<ScheduledMessage[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [cancelling, setCancelling] = useState<ScheduledMessage | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!open) return;
    let live = true;
    void scheduledAction({ campId: ctx.campId, groupId: ctx.groupId }).then((r) => {
      if (!live) return;
      setFailed(!r.ok);
      setItems(r.ok ? r.data.items : []);
    });
    return () => {
      live = false;
    };
  }, [open, ctx.campId, ctx.groupId, version]);

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={mobile ? "bottom" : "right"} className="w-full sm:max-w-[400px]">
        <SheetHeader>
          <SheetTitle>Scheduled messages</SheetTitle>
          <SheetDescription>Only you see these until they&apos;re posted.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          {items === null ? (
            <div className="space-y-3" role="status" aria-label="Loading">
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : failed ? (
            <Alert variant="destructive">
              <AlertDescription>We couldn&apos;t load your scheduled messages. Close this and try again.</AlertDescription>
            </Alert>
          ) : items.length === 0 ? (
            <EmptyState icon={CalendarClockIcon} title="Nothing scheduled" description="Use Schedule in the message box to post later." />
          ) : (
            <ItemGroup className="divide-y">
              {items.map((m) => (
                <Item key={m.id} className="flex-col items-stretch px-0">
                  <ItemContent>
                    <ItemTitle>
                      <DateText value={m.sendAt} format="datetime" timeZone={ctx.timeZone} />
                      {m.announcement ? <Badge variant="secondary">Announcement</Badge> : null}
                    </ItemTitle>
                    <ItemDescription className="line-clamp-3">{m.body}</ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button variant="outline" className="h-11" disabled={!ctx.online} onClick={() => onEdit(m)}>
                      Edit
                    </Button>
                    <Button variant="ghost" className="h-11 text-destructive" disabled={!ctx.online} onClick={() => setCancelling(m)}>
                      Cancel message
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </div>
        <ConfirmDialog
          open={cancelling !== null}
          onOpenChange={(o) => !o && setCancelling(null)}
          title="Cancel this scheduled message?"
          description="It won't be posted."
          confirmLabel="Cancel message"
          cancelLabel="Keep"
          tone="destructive"
          onConfirm={async () => {
            const r = await cancelScheduledAction({ campId: ctx.campId, groupId: ctx.groupId, id: cancelling!.id });
            if (!r.ok) {
              toast.add({ title: r.problem.detail ?? "Couldn't cancel it.", type: "error" });
              return false;
            }
            setCancelling(null);
            setVersion((v) => v + 1);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

// ---- Stickers (GIFs stay hidden until a provider is confirmed) ----
export function StickerPicker({ packs, disabled, onPick }: { packs: StickerPack[]; disabled?: boolean; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  if (!packs.length) return null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button type="button" variant="ghost" size="icon" className="size-11" aria-label="Stickers" disabled={disabled} />}
      >
        <span aria-hidden className="text-lg leading-none">
          ☺
        </span>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-2">
        <Tabs defaultValue={packs[0]!.id}>
          <TabsList className="w-full">
            {packs.map((p) => (
              <TabsTrigger key={p.id} value={p.id}>
                {p.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {packs.map((p) => (
            <TabsContent key={p.id} value={p.id} className="grid grid-cols-4 gap-1 pt-2">
              {p.stickers.map((s) => (
                <Button
                  key={s.id}
                  variant="ghost"
                  className="size-16 p-1"
                  aria-label={`Send sticker: ${s.label}`}
                  onClick={() => {
                    setOpen(false);
                    onPick(s.id);
                  }}
                >
                  <Image src={s.url} alt="" width={56} height={56} unoptimized />
                </Button>
              ))}
            </TabsContent>
          ))}
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}

// ---- Members ----
export function MembersSheet({
  open,
  onOpenChange,
  members,
  settingsHref,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  members: GroupMember[];
  settingsHref?: string;
}) {
  const mobile = useIsMobile();
  const [q, setQ] = useState("");
  const list = members.filter((m) => !q.trim() || m.person.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={mobile ? "bottom" : "right"} className="w-full sm:max-w-[360px]">
        <SheetHeader>
          <SheetTitle>Members ({members.length})</SheetTitle>
          <SheetDescription>Admins and moderators are listed first.</SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pb-4">
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search members"
            aria-label="Search members"
            className="h-11 text-base md:text-sm"
          />
          <ItemGroup className="min-h-0 flex-1 overflow-y-auto">
            {list.map((m) => (
              <Item key={m.person.id} size="sm" className="px-0">
                <ItemMedia>
                  <Avatar className="size-9">
                    <AvatarFallback className="bg-muted">
                      <PersonPlaceholder />
                    </AvatarFallback>
                  </Avatar>
                </ItemMedia>
                <ItemContent>
                  <ItemTitle>{m.person.name}</ItemTitle>
                </ItemContent>
                {m.role !== "member" ? <Badge variant="secondary">{roleLabels[m.role]}</Badge> : null}
              </Item>
            ))}
            {list.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No members match &lsquo;{q}&rsquo;.</p>
            ) : null}
          </ItemGroup>
          {settingsHref ? (
            <ButtonLink href={settingsHref} variant="outline" className="h-11">
              Manage members
            </ButtonLink>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ---- Consent-aware AI ----
export function AiPanel({
  open,
  onOpenChange,
  ctx,
  group,
  features,
  billingHref,
  onUsePoll,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  ctx: Ctx;
  group: GroupDetail;
  features: readonly string[];
  billingHref: string;
  onUsePoll: (poll: PollInput) => void;
  onChanged: () => void;
}) {
  const mobile = useIsMobile();
  const [summary, setSummary] = useState<AiSummary | null>(null);
  const [suggestion, setSuggestion] = useState<AiSuggestion | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load(kind: "summary" | "poll" | "event" | "todos") {
    setLoading(kind);
    setError(null);
    if (kind === "summary") {
      const r = await aiSummaryAction({ campId: ctx.campId, groupId: ctx.groupId });
      setLoading(null);
      if (!r.ok) return setError(r.problem.detail ?? "The summary isn't available right now.");
      return setSummary(r.data);
    }
    const r = await aiSuggestionAction({ campId: ctx.campId, groupId: ctx.groupId, kind });
    setLoading(null);
    if (!r.ok) return setError(r.problem.detail ?? "Suggestions aren't available right now.");
    setSuggestion(r.data);
  }

  const body = !group.ai.enabled ? (
    <EmptyState
      icon={SparklesIcon}
      title="AI help is off for this group"
      description={
        group.isAdmin
          ? "Turn it on in Settings › AI. Each member still chooses whether their messages are used."
          : "A group admin can turn it on."
      }
    />
  ) : (
    <ConsentGate
      consentKey={`group-ai-${group.id}`}
      given={group.ai.myConsent}
      title="Agree to AI help"
      description={AI_CONSENT_COPY}
      confirmLabel="I agree"
      onConsent={async () => {
        const r = await setAiConsentAction({ campId: ctx.campId, groupId: ctx.groupId, consent: true });
        if (!r.ok) throw new Error(r.problem.detail ?? "Couldn't save your choice.");
        onChanged();
      }}
    >
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          {group.ai.consentCount} of {group.ai.memberCount} members agreed. Messages from members who didn&apos;t agree are never used.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-11" disabled={!ctx.online || loading !== null} onClick={() => void load("summary")}>
            <SparklesIcon aria-hidden />
            Summarise unread
          </Button>
          <Button variant="outline" className="h-11" disabled={!ctx.online || loading !== null} onClick={() => void load("poll")}>
            <VoteIcon aria-hidden />
            Suggest a poll
          </Button>
          <Button variant="outline" className="h-11" disabled={!ctx.online || loading !== null} onClick={() => void load("event")}>
            <CalendarClockIcon aria-hidden />
            Plan an event
          </Button>
          <Button variant="outline" className="h-11" disabled={!ctx.online || loading !== null} onClick={() => void load("todos")}>
            <ListTodoIcon aria-hidden />
            Find action items
          </Button>
        </div>
        {loading ? (
          <div className="space-y-2" role="status" aria-label="Working">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : null}
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {summary && !loading ? (
          <section aria-label="Summary" className="space-y-2 rounded-card border p-3">
            <ul className="list-disc space-y-1 ps-5 text-sm">
              {summary.text.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Based on {summary.used} messages. {summary.leftOut} left out because their authors didn&apos;t agree.
            </p>
          </section>
        ) : null}
        {suggestion && !loading ? (
          <section aria-label="Suggestion" className="space-y-2 rounded-card border p-3 text-sm">
            {suggestion.kind === "poll" ? (
              <>
                <p className="font-medium">{suggestion.poll.question}</p>
                <p className="text-muted-foreground">{suggestion.poll.options.join(" · ")}</p>
                <Button className="h-11" onClick={() => onUsePoll(suggestion.poll)}>
                  Review and post poll
                </Button>
              </>
            ) : suggestion.kind === "event" ? (
              <>
                <p className="font-medium">{suggestion.event.title}</p>
                <p className="text-muted-foreground">
                  {suggestion.event.date} at {suggestion.event.startTime}
                  {suggestion.event.location ? ` · ${suggestion.event.location}` : ""}
                </p>
                <p className="text-muted-foreground">Create it from the Plan tab.</p>
              </>
            ) : (
              <ul className="list-disc space-y-1 ps-5">
                {suggestion.todos.map((t) => (
                  <li key={t.title}>{t.title}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">{suggestion.note}</p>
          </section>
        ) : null}
        <Button
          variant="link"
          className="h-auto px-0 text-sm"
          onClick={async () => {
            const r = await setAiConsentAction({ campId: ctx.campId, groupId: ctx.groupId, consent: false });
            if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't save your choice.", type: "error" });
            toast.add({ title: "AI will stop using your messages from now on.", type: "success" });
            onChanged();
          }}
        >
          Stop using my messages
        </Button>
      </div>
    </ConsentGate>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={mobile ? "bottom" : "right"} className="w-full sm:max-w-[400px]">
        <SheetHeader>
          <SheetTitle>AI help</SheetTitle>
          <SheetDescription>Optional. Only uses messages from members who agreed.</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <PlanGate feature="ai" featureName="AI help" features={features} isAdmin={group.isAdmin} billingHref={billingHref}>
            {body}
          </PlanGate>
        </div>
      </SheetContent>
    </Sheet>
  );
}
