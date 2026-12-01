"use client";

import { useId, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { FileIcon, MicIcon, PaperclipIcon, SendIcon, XIcon } from "lucide-react";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentGroup,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EmojiPicker } from "./EmojiPicker";
import { MentionPicker } from "./MentionPicker";
import type { FeedPerson } from "./types";
import { VoiceRecorder } from "./VoiceRecorder";

export type ComposerProps = {
  onSend: (text: string, attachments: File[]) => Promise<void>;
  placeholder?: string;
  label?: string;
  allowAttachments?: boolean;
  /** File types for the picker, e.g. "image/*,application/pdf". */
  accept?: string;
  allowVoice?: boolean;
  mentions?: FeedPerson[];
  /** Why the user can't send right now (offline, muted). Disables the composer. */
  disabledReason?: string;
};

export function Composer({
  onSend,
  placeholder = "Write a message",
  label = "Message",
  allowAttachments,
  accept,
  allowVoice,
  mentions,
  disabledReason,
}: ComposerProps) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [recording, setRecording] = useState(false);
  const reasonId = useId();
  const disabled = Boolean(disabledReason);
  const canSend = !disabled && !pending && (text.trim().length > 0 || files.length > 0);

  async function send(body: string, attachments: File[]) {
    setPending(true);
    try {
      await onSend(body, attachments);
      return true;
    } catch {
      toast.add({ title: "Message not sent", description: "Check your connection and try again.", type: "error" });
      return false;
    } finally {
      setPending(false);
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend) return;
    if (await send(text.trim(), files)) {
      setText("");
      setFiles([]);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  }

  function pickFiles() {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.multiple = true;
    if (accept) picker.accept = accept;
    picker.addEventListener("change", () => {
      const chosen = Array.from(picker.files ?? []);
      if (chosen.length) setFiles((current) => [...current, ...chosen]);
    });
    picker.click();
  }

  const insert = (value: string) => setText((current) => (current && !current.endsWith(" ") ? `${current} ${value}` : current + value));

  if (recording) {
    return (
      <VoiceRecorder
        onCancel={() => setRecording(false)}
        onSend={async (blob) => {
          const file = new File([blob], `voice-note-${Date.now()}.webm`, { type: blob.type || "audio/webm" });
          if (await send("", [file])) setRecording(false);
        }}
      />
    );
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-2 border-t border-border bg-card p-3">
      {files.length > 0 ? (
        <AttachmentGroup aria-label="Attachments to send">
          {files.map((file, index) => (
            <Attachment key={`${file.name}-${index}`} size="sm">
              <AttachmentMedia>
                <FileIcon aria-hidden />
              </AttachmentMedia>
              <AttachmentContent>
                <AttachmentTitle>{file.name}</AttachmentTitle>
              </AttachmentContent>
              <AttachmentActions>
                <AttachmentAction aria-label={`Remove ${file.name}`} onClick={() => setFiles((all) => all.filter((_, i) => i !== index))}>
                  <XIcon aria-hidden />
                </AttachmentAction>
              </AttachmentActions>
            </Attachment>
          ))}
        </AttachmentGroup>
      ) : null}
      <Textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        aria-label={label}
        aria-describedby={disabledReason ? reasonId : undefined}
        disabled={disabled}
        rows={2}
        className="min-h-11 resize-none rounded-control"
      />
      <div className="flex items-center gap-1">
        {allowAttachments ? (
          <IconButton label="Attach files" onClick={pickFiles} disabled={disabled}>
            <PaperclipIcon aria-hidden />
          </IconButton>
        ) : null}
        <EmojiPicker onPick={insert} disabled={disabled} />
        {mentions && mentions.length > 0 ? (
          <MentionPicker people={mentions} onPick={(person) => insert(`@${person.name} `)} disabled={disabled} />
        ) : null}
        {allowVoice ? (
          <IconButton label="Record a voice note" onClick={() => setRecording(true)} disabled={disabled}>
            <MicIcon aria-hidden />
          </IconButton>
        ) : null}
        <Button type="submit" className="ms-auto h-11 px-4" disabled={!canSend} aria-busy={pending}>
          {pending ? <Spinner aria-hidden /> : <SendIcon aria-hidden />}
          Send
        </Button>
      </div>
      {disabledReason ? (
        <p id={reasonId} className="text-[13px] text-muted-foreground">
          {disabledReason}
        </p>
      ) : null}
    </form>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button type="button" variant="ghost" size="icon" className="size-11" aria-label={label} onClick={onClick} disabled={disabled} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
