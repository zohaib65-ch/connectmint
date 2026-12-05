"use client";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import { PlusIcon, XIcon } from "lucide-react";
import { EventCard } from "@/components/shared/feeds/EventCard";
import { EmojiPicker } from "@/components/shared/feeds/EmojiPicker";
import { MentionPicker } from "@/components/shared/feeds/MentionPicker";
import type { FeedPerson } from "@/components/shared/feeds/types";
import { FileDropzone, type UploadedFile } from "@/components/forms/FileDropzone";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useIsMobile } from "@/hooks/use-mobile";
import { useOnline } from "@/hooks/use-online";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import type { SharedEvent, WallPostKind } from "@/lib/api/domains/wall/types";
import type { Problem } from "@/lib/api/problem";
import { makeUploader } from "@/lib/uploads/upload";
import { zonedToUtc } from "@/lib/format/date";
import { mentionSearchAction } from "../actions";
import { retryAfter, toFeedEvent } from "../adapters";
import { eventHref, type WallCtx } from "../context";
import { MAX_ATTACHMENTS, mentionsIn, POST_MAX } from "../schemas";

export type ComposerSubmit = {
  kind: WallPostKind;
  body: string;
  mentions: string[];
  attachmentUploadIds: string[];
  poll?: { question: string; options: string[]; multiple: boolean; anonymous: boolean; closesAt?: string };
  eventId?: string;
};

type Props = {
  ctx: WallCtx;
  initialEvent?: SharedEvent | null;
  eventProblem?: boolean;
  /** Resolves with null on success, or the server problem. */
  onSubmit: (input: ComposerSubmit) => Promise<Problem | null>;
  /** Offline text posts and questions are queued instead (rule 17). */
  onQueue: (input: ComposerSubmit) => Promise<void>;
  textRef?: React.RefObject<HTMLTextAreaElement | null>;
};

const submitLabels: Record<WallPostKind, string> = {
  post: "Post",
  question: "Ask question",
  poll: "Post poll",
  announcement: "Post announcement",
};
const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/heic", "video/mp4", "application/pdf"];

type Errors = Partial<Record<"body" | "question" | "options" | "closes" | "form", string>>;

/** WallComposer: kind toggle, text with mentions and emoji, photos and files, poll builder and a shared event chip. */
export function WallComposer({ ctx, initialEvent, eventProblem, onSubmit, onQueue, textRef }: Props) {
  const online = useOnline();
  const mobile = useIsMobile();
  const id = useId();
  const [open, setOpen] = useState(Boolean(initialEvent));
  const [kind, setKind] = useState<WallPostKind>("post");
  const [body, setBody] = useState("");
  const [picked, setPicked] = useState<FeedPerson[]>([]);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [closesDate, setClosesDate] = useState("");
  const [closesTime, setClosesTime] = useState("");
  const [event, setEvent] = useState<SharedEvent | null>(initialEvent ?? null);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const localRef = useRef<HTMLTextAreaElement | null>(null);
  const ref = textRef ?? localRef;
  const uploader = useMemo(() => makeUploader(ctx.campId, "chat_media"), [ctx.campId]);
  const offlineHint = "You're offline. Connect to add this.";
  const search = useCallback(
    async (q: string) => {
      const r = await mentionSearchAction({ campId: ctx.campId, q });
      return r.data.map((p) => ({ id: p.id, name: p.name, avatarUrl: p.avatarUrl }));
    },
    [ctx.campId],
  );

  const reset = () => {
    setBody("");
    setPicked([]);
    setFiles([]);
    setQuestion("");
    setOptions(["", ""]);
    setMultiple(false);
    setAnonymous(false);
    setClosesDate("");
    setClosesTime("");
    setEvent(null);
    setKind("post");
    setErrors({});
  };

  const validate = (): { ok: true; input: ComposerSubmit } | { ok: false; errors: Errors } => {
    const e: Errors = {};
    const text = body.trim();
    const uploads = files.filter((f) => f.status === "done" && f.uploadId).map((f) => f.uploadId as string);
    if (files.some((f) => f.status === "uploading")) e.form = "Wait for your files to finish uploading.";
    if (text.length > POST_MAX) e.body = "Keep posts under 5,000 characters.";
    let poll: ComposerSubmit["poll"];
    if (kind === "poll") {
      const opts = options.map((o) => o.trim()).filter(Boolean);
      if (!question.trim()) e.question = "Ask a question for your poll.";
      else if (question.length > 300) e.question = "Keep the question under 300 characters.";
      if (opts.length < 2) e.options = "Add at least two options.";
      else if (new Set(opts.map((o) => o.toLowerCase())).size !== opts.length) e.options = "Each option must be different.";
      else if (opts.some((o) => o.length > 100)) e.options = "Keep each option under 100 characters.";
      let closesAt: string | undefined;
      if (closesDate || closesTime) {
        closesAt = closesDate && closesTime ? zonedToUtc(closesDate, closesTime, ctx.timeZone) : undefined;
        const t = closesAt ? Date.parse(closesAt) : NaN;
        if (!Number.isFinite(t) || t <= Date.now() || t > Date.now() + 90 * 86_400_000) e.closes = "Pick a closing time in the future.";
      }
      poll = { question: question.trim(), options: opts, multiple, anonymous, closesAt };
    } else if (!text && uploads.length === 0) e.body = "Write something or add a photo before posting.";
    if (Object.keys(e).length) return { ok: false, errors: e };
    return {
      ok: true,
      input: { kind, body: text, mentions: mentionsIn(text, picked), attachmentUploadIds: uploads, poll, eventId: event?.id },
    };
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const v = validate();
    if (!v.ok) {
      setErrors(v.errors);
      const firstId = v.errors.body ? `${id}-body` : v.errors.question ? `${id}-q` : v.errors.options ? `${id}-o0` : undefined;
      if (firstId) document.getElementById(firstId)?.focus();
      return;
    }
    setErrors({});
    if (!online) {
      await onQueue(v.input);
      reset();
      return;
    }
    setPending(true);
    const problem = await onSubmit(v.input);
    setPending(false);
    if (!problem) {
      reset();
      setOpen(false);
      return;
    }
    if (problem.status === 429) {
      const n = retryAfter(problem) ?? 30;
      setErrors({ form: `You're posting a lot right now. Try again in ${n} seconds.` });
    } else if (problem.code === "not_verified") setErrors({ form: "Verify your household to post." });
    else if (problem.status === 422 && problem.errors?.length) {
      const e: Errors = {};
      for (const f of problem.errors) {
        if (f.field === "body") e.body = f.message;
        else if (f.field === "poll.question") e.question = f.message;
        else if (f.field === "poll.options") e.options = f.message;
        else if (f.field === "poll.closesAt") e.closes = f.message;
        else e.form = f.message;
      }
      setErrors(e);
    } else
      setErrors({ form: problem.code === "event_not_shareable" ? "That event can't be shared." : "Your post wasn't sent. Try again." });
  };

  const queueable = kind === "post" || kind === "question";
  const kinds: { value: WallPostKind; label: string }[] = [
    { value: "post", label: "Post" },
    { value: "question", label: "Question" },
    { value: "poll", label: "Poll" },
    ...(ctx.canAnnounce ? [{ value: "announcement" as const, label: "Announcement" }] : []),
  ];

  const trigger = (
    <Button
      variant="outline"
      className="h-12 w-full justify-start rounded-card bg-card px-4 text-muted-foreground"
      onClick={() => {
        setOpen(true);
        setTimeout(() => ref.current?.focus(), 50);
      }}
    >
      Share something with the camp
    </Button>
  );

  const form = (
    <form
      noValidate
      onSubmit={submit}
      aria-label="New post"
      className={mobile ? "flex flex-col gap-4 px-4 pb-4" : "flex flex-col gap-4 rounded-card border border-border bg-card p-4"}
    >
      {eventProblem ? (
        <Alert>
          <AlertDescription>That event can&apos;t be shared. It may not be published yet.</AlertDescription>
        </Alert>
      ) : null}
      <Field>
        <FieldLabel id={`${id}-kind`}>Kind</FieldLabel>
        <ToggleGroup
          variant="outline"
          aria-labelledby={`${id}-kind`}
          value={[kind]}
          onValueChange={(next: string[]) => next[0] && setKind(next[0] as WallPostKind)}
          className="flex-wrap"
        >
          {kinds.map((k) => (
            <ToggleGroupItem
              key={k.value}
              value={k.value}
              className="min-h-11 min-w-11"
              disabled={!online && !(k.value === "post" || k.value === "question")}
            >
              {k.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        {!online ? <FieldDescription>{offlineHint}</FieldDescription> : null}
      </Field>

      <Field data-invalid={Boolean(errors.body)}>
        <FieldLabel htmlFor={`${id}-body`}>{kind === "poll" ? "Text (optional)" : "Text"}</FieldLabel>
        <Textarea
          id={`${id}-body`}
          ref={ref}
          rows={4}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Share news, ask a question or start a poll"
          aria-invalid={Boolean(errors.body)}
        />
        {errors.body ? <FieldError>{errors.body}</FieldError> : null}
        <div className="flex items-center gap-1">
          <EmojiPicker onPick={(e) => setBody((b) => b + e)} />
          <MentionPicker
            people={[]}
            search={search}
            onPick={(p) => {
              setPicked((all) => [...all.filter((x) => x.id !== p.id), p]);
              setBody((b) => `${b}${b && !b.endsWith(" ") ? " " : ""}@${p.name} `);
            }}
          />
        </div>
      </Field>

      {kind === "poll" ? (
        <FieldSet className="flex flex-col gap-3 rounded-control border border-border p-3">
          <FieldLegend variant="label">Poll</FieldLegend>
          <Field data-invalid={Boolean(errors.question)}>
            <FieldLabel htmlFor={`${id}-q`}>Poll question</FieldLabel>
            <Textarea
              id={`${id}-q`}
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              aria-invalid={Boolean(errors.question)}
            />
            {errors.question ? <FieldError>{errors.question}</FieldError> : null}
          </Field>
          {options.map((o, i) => (
            <Field key={i} orientation="horizontal" data-invalid={Boolean(errors.options)}>
              <FieldLabel htmlFor={`${id}-o${i}`} className="w-20 shrink-0">
                Option {i + 1}
              </FieldLabel>
              <Input
                id={`${id}-o${i}`}
                value={o}
                maxLength={100}
                onChange={(e) => setOptions((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
                aria-invalid={Boolean(errors.options)}
              />
              {options.length > 2 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-11"
                  onClick={() => setOptions((all) => all.filter((_, j) => j !== i))}
                >
                  <XIcon aria-hidden />
                  <span className="sr-only">Remove option {i + 1}</span>
                </Button>
              ) : null}
            </Field>
          ))}
          {errors.options ? <FieldError>{errors.options}</FieldError> : null}
          {options.length < 10 ? (
            <Button type="button" variant="outline" className="h-11 self-start" onClick={() => setOptions((all) => [...all, ""])}>
              <PlusIcon aria-hidden />
              Add option
            </Button>
          ) : null}
          <Field orientation="horizontal">
            <Switch id={`${id}-multi`} checked={multiple} onCheckedChange={setMultiple} aria-labelledby={`${id}-multi-l`} />
            <FieldLabel id={`${id}-multi-l`} htmlFor={`${id}-multi`}>
              Multiple choice
            </FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Switch id={`${id}-anon`} checked={anonymous} onCheckedChange={setAnonymous} aria-labelledby={`${id}-anon-l`} />
            <FieldLabel id={`${id}-anon-l`} htmlFor={`${id}-anon`}>
              Anonymous votes
            </FieldLabel>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field data-invalid={Boolean(errors.closes)}>
              <FieldLabel htmlFor={`${id}-cd`}>Poll closes on (optional)</FieldLabel>
              <Input
                id={`${id}-cd`}
                type="date"
                value={closesDate}
                onChange={(e) => setClosesDate(e.target.value)}
                aria-invalid={Boolean(errors.closes)}
              />
            </Field>
            <Field data-invalid={Boolean(errors.closes)}>
              <FieldLabel htmlFor={`${id}-ct`}>At</FieldLabel>
              <Input
                id={`${id}-ct`}
                type="time"
                value={closesTime}
                onChange={(e) => setClosesTime(e.target.value)}
                aria-invalid={Boolean(errors.closes)}
              />
            </Field>
          </div>
          {errors.closes ? <FieldError>{errors.closes}</FieldError> : null}
          <FieldDescription>Anonymous votes can&apos;t be changed after posting. Times are in the camp&apos;s time zone.</FieldDescription>
        </FieldSet>
      ) : null}

      {online ? (
        <FileDropzone
          accept={ACCEPT}
          maxSizeBytes={20 * 1024 * 1024}
          maxFiles={MAX_ATTACHMENTS}
          value={files}
          onChange={setFiles}
          uploader={uploader}
          label="Photos, videos and files"
          description="Up to 10. Location data is removed from photos."
        />
      ) : (
        <p className="text-[13px] text-muted-foreground">{offlineHint}</p>
      )}

      {event ? (
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <EventCard event={toFeedEvent(event)} timeZone={ctx.timeZone} href={eventHref(ctx, event.id)} variant="compact" />
          </div>
          <Button type="button" variant="ghost" size="icon" className="size-11" onClick={() => setEvent(null)}>
            <XIcon aria-hidden />
            <span className="sr-only">Remove shared event</span>
          </Button>
        </div>
      ) : null}

      {errors.form ? (
        <Alert variant="destructive">
          <AlertDescription>{errors.form}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" className="h-11" onClick={() => (reset(), setOpen(false))}>
          Cancel
        </Button>
        <Button type="submit" className="h-11" disabled={pending || (!online && !queueable)} aria-busy={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          {submitLabels[kind]}
        </Button>
      </div>
    </form>
  );

  // Mobile: a single-line trigger that slides up a Drawer. Desktop: the composer expands inline.
  if (mobile) {
    return (
      <>
        {trigger}
        <Drawer open={open} onOpenChange={(o) => !pending && setOpen(o)}>
          <DrawerContent className="max-h-[92vh]">
            <DrawerHeader>
              <DrawerTitle className="font-heading">New post</DrawerTitle>
            </DrawerHeader>
            <div className="overflow-y-auto">{form}</div>
          </DrawerContent>
        </Drawer>
      </>
    );
  }
  return open ? form : trigger;
}
