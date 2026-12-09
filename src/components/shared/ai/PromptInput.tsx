"use client";

// AI Elements PromptInput: a Field-wrapped Textarea with a Send (or Stop) button. Enter sends, Shift+Enter adds a line.
// 16px text on phones so iOS doesn't zoom; a character counter appears after 3,500 characters.

import { useId, useState, type ReactNode } from "react";
import { SendIcon, SquareIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const MAX = 4000;

export type PromptInputProps = {
  onSubmit: (text: string) => void;
  onStop?: () => void;
  streaming?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  placeholder: string;
  label: string;
  tools?: ReactNode;
  footnote?: ReactNode;
  value?: string;
  onValueChange?: (v: string) => void;
};

export function PromptInput({
  onSubmit,
  onStop,
  streaming,
  disabled,
  disabledReason,
  placeholder,
  label,
  tools,
  footnote,
  value: controlled,
  onValueChange,
}: PromptInputProps) {
  const id = useId();
  const [own, setOwn] = useState("");
  const value = controlled ?? own;
  const setValue = onValueChange ?? setOwn;
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const text = value.trim();
    if (!text) return setError("Type a question first.");
    if (text.length > MAX) return setError("Keep your message under 4,000 characters.");
    setError(null);
    onSubmit(text);
    setValue("");
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-2 border-t bg-card p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
      onSubmit={(e) => {
        e.preventDefault();
        if (!streaming) submit();
      }}
    >
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor={id} className="sr-only">
          {label}
        </FieldLabel>
        <Textarea
          id={id}
          value={value}
          rows={2}
          disabled={disabled}
          placeholder={placeholder}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="max-h-48 min-h-14 resize-none text-base md:text-[15px]"
          onChange={(e) => {
            setValue(e.target.value);
            if (error && e.target.value.trim()) setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (!streaming && !disabled) submit();
            }
          }}
        />
        {error ? <FieldError id={`${id}-error`}>{error}</FieldError> : null}
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        {tools}
        <span className={cn("ml-auto text-xs tabular text-muted-foreground", value.length <= 3500 && "sr-only")} aria-live="polite">
          {value.length > 3500 ? `${value.length.toLocaleString("en-GB")} of 4,000 characters` : ""}
        </span>
        {streaming ? (
          <Button type="button" variant="outline" onClick={onStop}>
            <SquareIcon aria-hidden />
            Stop
          </Button>
        ) : (
          <Button type="submit" disabled={disabled}>
            <SendIcon aria-hidden />
            Send
          </Button>
        )}
      </div>
      {disabled && disabledReason ? <p className="text-sm text-muted-foreground">{disabledReason}</p> : null}
      {footnote ? <p className="text-xs text-muted-foreground">{footnote}</p> : null}
    </form>
  );
}
