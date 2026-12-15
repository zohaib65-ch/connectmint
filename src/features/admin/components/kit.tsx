"use client";

// Small client helpers shared by the batch 10 admin screens: a write hook (pending, offline guard, toasts,
// refresh), labelled inputs and a plain select. Everything renders shadcn components.

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { DatePicker } from "@/components/forms/fields-advanced";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Problem } from "@/lib/api/problem";
import type { ActionResult } from "../actions";

export const OFFLINE = "You're offline. Connect to make changes.";

export type FieldErrors = Record<string, string>;

/** Field errors from a 422 problem, keyed by field. */
export const fieldErrors = (p: Problem): FieldErrors => Object.fromEntries((p.errors ?? []).map((e) => [e.field, e.message]));

/** Plain-language message for a problem (used in toasts and inline alerts). */
export function problemText(p: Problem): string {
  if (p.status === 412) return "Someone else changed this while you were editing. We've loaded the latest version.";
  if (p.status === 423 && p.code === "tenant_suspended") return "This camp is suspended, so changes are paused.";
  if (p.status === 422 && p.errors?.length) return p.errors.map((e) => e.message).join(" ");
  return p.detail ?? p.title ?? "Something went wrong. Try again.";
}

/**
 * Runs a Server Action: blocks while offline, toasts the outcome and refreshes the route on success.
 * Returns the data, or null after showing the problem (412/409 also refresh so the latest version loads).
 */
export function useAdminWrite() {
  const router = useRouter();
  const online = useOnline();
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<FieldErrors>({});
  const run = <T,>(call: () => Promise<ActionResult<T>>, opts: { success?: string; onDone?: (data: T) => void; refresh?: boolean; onProblem?: (p: Problem) => boolean | void } = {}) =>
    new Promise<T | null>((resolve) => {
      if (!online) {
        toast.add({ title: OFFLINE, type: "error" });
        resolve(null);
        return;
      }
      start(async () => {
        setErrors({});
        let r: ActionResult<T>;
        try {
          r = await call();
        } catch {
          toast.add({ title: "That didn't work", description: "Something went wrong. Try again.", type: "error" });
          resolve(null);
          return;
        }
        if (!r.ok) {
          if (opts.onProblem?.(r.problem)) return resolve(null);
          if (r.problem.status === 422 && r.problem.errors?.length) setErrors(fieldErrors(r.problem));
          toast.add({ title: r.problem.status === 422 ? "Check the highlighted fields" : (r.problem.title ?? "That didn't work"), description: problemText(r.problem), type: "error" });
          if (r.problem.status === 412 || r.problem.status === 409) router.refresh();
          resolve(null);
          return;
        }
        if (opts.success) toast.add({ title: opts.success, type: "success" });
        opts.onDone?.(r.data);
        if (opts.refresh !== false) router.refresh();
        resolve(r.data);
      });
    });
  return { run, pending, online, errors, setErrors };
}

export function TextInput({
  id,
  label,
  value,
  onChange,
  error,
  description,
  type = "text",
  placeholder,
  disabled,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  description?: ReactNode;
  type?: "text" | "email" | "number" | "url" | "search" | "password" | "color";
  placeholder?: string;
  disabled?: boolean;
  maxLength?: number;
}) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        aria-invalid={!!error}
        onChange={(e) => onChange(e.target.value)}
      />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}

/** Date field on the shadcn DatePicker. Value is "YYYY-MM-DD" or "". */
export function DateInput({ id, label, value, onChange, error, description }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; description?: ReactNode }) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <DatePicker id={id} value={value} onChange={onChange} invalid={!!error} clearable />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}

export function TextArea({ id, label, value, onChange, error, description, rows = 3, maxLength }: { id: string; label: string; value: string; onChange: (v: string) => void; error?: string; description?: ReactNode; rows?: number; maxLength?: number }) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea id={id} rows={rows} value={value} maxLength={maxLength} aria-invalid={!!error} onChange={(e) => onChange(e.target.value)} />
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}

export type Option = { value: string; label: string };

export function SelectInput({ id, label, value, onChange, options, error, placeholder = "Choose one", description }: { id: string; label: string; value: string; onChange: (v: string) => void; options: Option[]; error?: string; placeholder?: string; description?: ReactNode }) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select items={options} value={value || null} onValueChange={(v) => onChange(String(v ?? ""))}>
        <SelectTrigger id={id} aria-invalid={!!error} className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {description ? <FieldDescription>{description}</FieldDescription> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}

/** Compact select for toolbars (no label row). */
export function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Option[] }) {
  return (
    <Select items={options} value={value} onValueChange={(v) => onChange(String(v ?? ""))}>
      <SelectTrigger aria-label={label} className="w-full sm:w-48">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Updates one search param and navigates (filters, tabs, pages). */
export function useParamNav(basePath: string, current: Record<string, string | undefined>) {
  const router = useRouter();
  return (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const next = { ...current, page: undefined, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    router.push(p.size ? `${basePath}?${p}` : basePath);
  };
}

/** Search box that applies on Enter or when cleared (keeps typing local). */
export function SearchBox({ label, value, onSearch }: { label: string; value: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(value);
  return (
    <form noValidate
      role="search"
      className="w-full sm:max-w-xs"
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(text.trim());
      }}
    >
      <Input
        type="search"
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (!e.target.value) onSearch("");
        }}
      />
    </form>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">{children}</div>;
}
