"use client";

import { z } from "zod";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useWatch } from "react-hook-form";
import { XIcon } from "lucide-react";
import { CheckboxField, SelectField, TextareaField, TextField } from "@/components/forms/fields";
import { ComboboxField, RadioCardField } from "@/components/forms/fields-choice";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { PlainSelect } from "@/features/bus/components/BusClient";
import type { Access, AccessLevel, GrantInput, PrincipalOption, PrincipalType } from "@/lib/api/domains/documents/types";
import type { Problem } from "@/lib/api/problem";
import { DialogShell, Unmapped, newKey, problemText, useDialogForm, type ClientResult } from "../../common/client";
import { createFolderAction, principalsAction, shareDocumentAction } from "../actions";
import { levelLabel, levelOptions } from "../labels";

type Row = { key: string; type: PrincipalType; id?: string; label: string; level: AccessLevel };
const keyOf = (p: { type: string; id?: string }) => `${p.type}:${p.id ?? ""}`;
const toInput = (rows: Row[]): GrantInput[] => rows.map((r) => ({ principal: { type: r.type, id: r.id }, level: r.level }));

/** Principals the caller may grant, fetched once per dialog. */
function usePrincipals(campId: string, forId: string, forType: "folder" | "document") {
  const [items, setItems] = useState<PrincipalOption[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void principalsAction({ campId, forId, forType })
      .then((r) => live && (r.ok ? setItems(r.data.items) : setError(problemText(r.problem))))
      .catch(() => live && setError("You're offline or the server didn't answer. Try again."));
    return () => {
      live = false;
    };
  }, [campId, forId, forType]);
  return { items, error };
}

/** Grant list: principal, level select, remove. Plus an "Add people" picker. */
function GrantEditor({ rows, setRows, options, error }: { rows: Row[]; setRows: (r: Row[]) => void; options: PrincipalOption[]; error?: string }) {
  const [pick, setPick] = useState("");
  const [level, setLevel] = useState<AccessLevel>("view");
  const [pickError, setPickError] = useState<string | null>(null);
  const available = options.filter((o) => !rows.some((r) => r.key === keyOf(o)));
  const add = () => {
    const o = options.find((x) => keyOf(x) === pick);
    if (!o) return setPickError("Pick a person, role or committee.");
    if (rows.some((r) => r.key === pick)) return setPickError(`${o.label} already has access.`);
    setRows([...rows, { key: pick, type: o.type, id: o.id, label: o.label, level }]);
    setPick("");
    setPickError(null);
  };
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col divide-y rounded-control border">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center gap-2 px-3 py-2">
            <span className="min-w-0 flex-1 text-sm font-medium">{r.label}</span>
            <div className="w-36">
              <PlainSelect id={`lvl-${r.key}`} label={`Access for ${r.label}`} hideLabel value={r.level} onChange={(v) => setRows(rows.map((x) => (x.key === r.key ? { ...x, level: v as AccessLevel } : x)))} options={levelOptions()} />
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label={`Remove ${r.label}`} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>
              <XIcon aria-hidden />
            </Button>
          </li>
        ))}
        {rows.length === 0 ? <li className="px-3 py-3 text-sm text-muted-foreground">No one has access yet. Add people below.</li> : null}
      </ul>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto] sm:items-end">
        <PlainSelect id="add-principal" label="Add people, roles or committees" value={pick} onChange={setPick} options={available.map((o) => ({ value: keyOf(o), label: o.memberCount !== undefined ? `${o.label} (${o.memberCount})` : o.label }))} placeholder="Pick who to add" />
        <PlainSelect id="add-level" label="Access" value={level} onChange={(v) => setLevel(v as AccessLevel)} options={levelOptions()} />
        <Button type="button" variant="outline" onClick={add} className="min-h-11">
          Add
        </Button>
      </div>
      {pickError ? <p className="text-sm text-destructive">{pickError}</p> : null}
    </div>
  );
}

/** Rough count of people a change removes, from the principals' member counts (the server returns the exact one). */
function narrowedBy(before: Row[], after: Row[], options: PrincipalOption[]) {
  const lowered = before.filter((b) => {
    const a = after.find((x) => x.key === b.key);
    return !a;
  });
  return lowered.reduce((n, r) => n + (r.type === "person" ? 1 : (options.find((o) => keyOf(o) === r.key)?.memberCount ?? 0)), 0);
}

/** Manage access for a folder or document: follow the parent, or a custom grant list. */
export function AccessDialog({
  campId,
  target,
  load,
  save,
  onClose,
}: {
  campId: string;
  target: { type: "folder" | "document"; id: string; name: string; version: number; parentLabel: string };
  load: () => Promise<ClientResult<Access>>;
  save: (input: { mode: "inherit" | "custom"; grants: GrantInput[] }, version: number) => Promise<ClientResult<Access & { removedPeopleCount: number }>>;
  onClose: () => void;
}) {
  const router = useRouter();
  const { items: options, error: optionsError } = usePrincipals(campId, target.id, target.type);
  const [access, setAccess] = useState<Access | null>(null);
  const [mode, setMode] = useState<"inherit" | "custom">("inherit");
  const [rows, setRows] = useState<Row[]>([]);
  const [initial, setInitial] = useState<Row[]>([]);
  const [alert, setAlert] = useState<string | null>(null);
  const [gError, setGError] = useState<string | undefined>();
  const [confirm, setConfirm] = useState<number | null>(null);
  const [pending, setPending] = useState(false);

  const apply = (r: Awaited<ReturnType<typeof load>> | null) => {
    if (!r?.ok) return setAlert(r ? problemText(r.problem) : "You're offline or the server didn't answer. Try again.");
    const list = r.data.grants.map((g) => ({ key: keyOf(g.principal), type: g.principal.type, id: g.principal.id, label: g.principal.label, level: g.level }));
    setAccess(r.data);
    setMode(r.data.mode);
    setRows(list);
    setInitial(list);
  };
  const reload = () => load().catch(() => null).then(apply);
  useEffect(() => {
    let live = true;
    void load()
      .catch(() => null)
      .then((r) => live && apply(r));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fail = (p: Problem) => {
    if (p.status === 412) {
      setAlert("Someone else changed access a moment ago. We loaded the latest; check it and save again.");
      void reload();
    } else if (p.code === "last_manager") setGError(target.type === "folder" ? "Keep at least one person who can manage this folder." : "Keep at least one person who can manage this document.");
    else setAlert(p.detail ?? problemText(p));
  };

  const commit = async () => {
    if (!access) return;
    setPending(true);
    const r = await save({ mode, grants: mode === "custom" ? toInput(rows) : [] }, access.version).catch(() => null);
    setPending(false);
    setConfirm(null);
    if (!r) return setAlert("You're offline or the server didn't answer. Try again.");
    if (!r.ok) return fail(r.problem);
    toast.add({ title: "Access updated", description: r.data.removedPeopleCount ? `${r.data.removedPeopleCount} people lost access.` : undefined, type: "success" });
    router.refresh();
    onClose();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    setGError(undefined);
    if (mode === "custom" && !rows.some((r) => r.level === "manage")) return setGError(target.type === "folder" ? "Keep at least one person who can manage this folder." : "Keep at least one person who can manage this document.");
    const lost = mode === "custom" ? narrowedBy(initial, rows, options ?? []) : 0;
    if (lost > 0) return setConfirm(lost);
    void commit();
  };

  const formId = "access-form";
  return (
    <DialogShell title={`Access to ${target.name}`} description="Choose who can view, edit or manage this." onClose={onClose} formId={formId} pending={pending} submitLabel="Save access" submitDisabledReason={!access ? "Loading access…" : undefined}>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {!access || !options ? (
          optionsError ? (
            <Unmapped text={optionsError} />
          ) : (
            <div className="flex flex-col gap-2" aria-busy>
              <Skeleton className="h-16" />
              <Skeleton className="h-24" />
            </div>
          )
        ) : (
          <>
            <FieldSet>
              <FieldLegend variant="label">How access works</FieldLegend>
              <RadioGroup value={mode} onValueChange={(v) => setMode(v as "inherit" | "custom")}>
                {(["inherit", "custom"] as const).map((m) => (
                  <FieldLabel key={m} htmlFor={`mode-${m}`} className="rounded-card">
                    <Field orientation="horizontal">
                      <FieldContent>
                        <FieldTitle id={`mode-${m}-title`}>{m === "inherit" ? target.parentLabel : "Custom"}</FieldTitle>
                        <FieldDescription>
                          {m === "inherit" ? (access.inheritedFrom ? `Follows ${access.inheritedFrom.name}.` : "Follows the library default: residents can view.") : "Pick exactly who has access."}
                        </FieldDescription>
                      </FieldContent>
                      <RadioGroupItem id={`mode-${m}`} value={m} aria-labelledby={`mode-${m}-title`} />
                    </Field>
                  </FieldLabel>
                ))}
              </RadioGroup>
            </FieldSet>
            {mode === "custom" ? (
              <GrantEditor rows={rows} setRows={setRows} options={options} error={gError} />
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {access.grants.map((g) => (
                  <li key={keyOf(g.principal)}>
                    {g.principal.label}: {levelLabel[g.level].toLowerCase()}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[13px] text-muted-foreground tabular-nums">{access.effectivePeopleCount} people have access now.</p>
          </>
        )}
        <Unmapped text={alert} />
      </form>
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Change access?"
        description={target.type === "folder" ? `About ${confirm} people will lose access to this folder and everything in it that uses the same access.` : `About ${confirm} people will lose access to this document.`}
        confirmLabel="Change access"
        tone="destructive"
        onConfirm={commit}
      />
    </DialogShell>
  );
}

/** DOC-03 Share: add principals at one level, with an optional message. */
export function ShareDialog({ campId, doc, inherits, onClose }: { campId: string; doc: { id: string; name: string }; inherits: boolean; onClose: () => void }) {
  const router = useRouter();
  const [key] = useState(newKey);
  const { items: options, error: optionsError } = usePrincipals(campId, doc.id, "document");
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(
    z.object({
      principals: z.array(z.string()).min(1, "Pick at least one person, role or committee."),
      level: z.string().min(1, "Pick an access level."),
      message: z.string().trim().max(280, "Keep the message under 280 characters."),
      notify: z.boolean(),
    }),
    { principals: [] as string[], level: "view", message: "", notify: true },
  );
  const submit = form.handleSubmit(async (v) => {
    const grants = v.principals.map((k): GrantInput => {
      const o = options!.find((x) => keyOf(x) === k)!;
      return { principal: { type: o.type, id: o.id }, level: v.level as AccessLevel };
    });
    const r = await shareDocumentAction({ campId, documentId: doc.id, key, grants, message: v.message || undefined, notify: v.notify }).catch(() => null);
    if (!r) return setAlert("You're offline or the server didn't answer. Try again.");
    if (!r.ok) {
      if (r.problem.code === "out_of_scope" || r.problem.code === "level_above_own") return setAlert(r.problem.detail ?? problemText(r.problem));
      return fail(r.problem);
    }
    toast.add({ title: "Document shared", type: "success" });
    router.refresh();
    onClose();
  });
  return (
    <DialogShell title={`Share ${doc.name}`} onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Share document" submitDisabledReason={!options ? "Loading people…" : undefined}>
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        {inherits ? (
          <Alert>
            <AlertDescription>This document will stop following its folder&apos;s access. It keeps the folder&apos;s people and adds the ones you pick.</AlertDescription>
          </Alert>
        ) : null}
        {options ? (
          <ComboboxField name="principals" control={c} label="Share with" multiple options={options.map((o) => ({ value: keyOf(o), label: o.label }))} placeholder="Search people, roles or committees" />
        ) : optionsError ? (
          <Unmapped text={optionsError} />
        ) : (
          <Skeleton className="h-11" />
        )}
        <SelectField name="level" control={c} label="Access level" options={levelOptions()} />
        <TextareaField name="message" control={c} label="Message (optional)" placeholder="Add a note for the people you're sharing with" />
        <CheckboxField name="notify" control={c} label="Notify people" />
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}

/** DOC-01 / DOC-02 New folder: name, description and access (follow the parent or custom). */
export function NewFolderDialog({ campId, base, parent, onClose }: { campId: string; base: string; parent: { id: string; name: string } | null; onClose: () => void }) {
  const router = useRouter();
  const [key] = useState(newKey);
  const { items: options } = usePrincipals(campId, parent?.id ?? "root", "folder");
  const [rows, setRows] = useState<Row[]>([]);
  const [gError, setGError] = useState<string | undefined>();
  const { formId, form, alert, setAlert, fail, c } = useDialogForm(
    z.object({
      name: z.string().trim().min(1, "Enter a folder name up to 80 characters, without slashes.").max(80, "Enter a folder name up to 80 characters, without slashes.").refine((v) => !v.includes("/"), "Enter a folder name up to 80 characters, without slashes."),
      description: z.string().trim().max(280, "Keep the description under 280 characters."),
      mode: z.string().min(1, "Choose who can see this folder."),
    }),
    { name: "", description: "", mode: "inherit" },
  );
  const mode = useWatch({ control: form.control, name: "mode" });
  const submit = form.handleSubmit(async (v) => {
    setGError(undefined);
    const r = await createFolderAction({ campId, key, parentId: parent?.id ?? null, name: v.name, description: v.description || undefined, access: { mode: v.mode, grants: v.mode === "custom" ? toInput(rows) : [] } }).catch(() => null);
    if (!r) return setAlert("You're offline or the server didn't answer. Try again.");
    if (!r.ok) {
      if (r.problem.code === "last_manager") return setGError("Keep at least one person who can manage this folder.");
      return fail(r.problem);
    }
    toast.add({ title: "Folder created", type: "success" });
    router.push(`${base}/documents/folders/${r.data.id}`);
  });
  return (
    <DialogShell title={parent ? `New folder in ${parent.name}` : "New folder"} onClose={onClose} formId={formId} pending={form.formState.isSubmitting} submitLabel="Create folder">
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-4">
        <TextField name="name" control={c} label="Folder name" placeholder="For example: Garden committee" />
        <TextareaField name="description" control={c} label="Description (optional)" placeholder="What goes in this folder" />
        <RadioCardField
          name="mode"
          control={c}
          label="Who can see it"
          options={[
            { value: "inherit", title: parent ? "Same as parent folder" : "Same as library default", description: parent ? `Follows ${parent.name}.` : "Everyone in the camp can view; camp admins manage." },
            { value: "custom", title: "Custom", description: "Pick exactly who has access. You can manage it." },
          ]}
        />
        {mode === "custom" ? options ? <GrantEditor rows={rows} setRows={setRows} options={options} error={gError} /> : <Skeleton className="h-24" /> : null}
        <Unmapped text={alert} />
      </form>
    </DialogShell>
  );
}
