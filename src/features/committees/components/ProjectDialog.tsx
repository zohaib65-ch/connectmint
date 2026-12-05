"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { applyServerErrors } from "@/components/forms/apply-server-errors";
import { DateField } from "@/components/forms/fields-advanced";
import { ComboboxField, PersonField, ToggleGroupField } from "@/components/forms/fields-choice";
import { TextareaField, TextField } from "@/components/forms/fields";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { Member, Priority, Project } from "@/lib/api/domains/committees/types";
import { createProjectAction, updateProjectAction } from "../actions";
import { projectSchema, type ProjectValues } from "../schemas";

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Create or edit a project (COM-03, COM-06, COM-07). Never optimistic. */
export function ProjectDialog({
  campId,
  committeeId,
  meId,
  today,
  members,
  projects,
  project,
  open,
  onOpenChange,
  onSaved,
}: {
  campId: string;
  committeeId: string;
  meId: string;
  /** Camp-local "YYYY-MM-DD", read on the server. */
  today: string;
  members: Member[];
  projects: Pick<Project, "id" | "title" | "status">[];
  project?: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (p: Project) => void;
}) {
  const online = useOnline();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isMember = members.some((m) => m.person.id === meId);
  const defaults: ProjectValues = {
    title: project?.title ?? "",
    description: project?.description ?? "",
    priority: project?.priority ?? "medium",
    ownerIds: project ? project.owners.map((o) => o.id) : isMember ? [meId] : [],
    deadline: project?.deadline ?? "",
    dependsOnIds: project?.dependsOn.map((d) => d.id) ?? [],
  };
  const form = useForm<ProjectValues>({ resolver: zodResolver(projectSchema(today)), defaultValues: defaults });
  const people = members.map((m) => ({ id: m.person.id, name: m.person.name, houseNumber: m.person.houseNumber, avatarUrl: m.person.avatarUrl ?? undefined }));
  const depOptions = projects
    .filter((p) => p.id !== project?.id && p.status !== "completed" && p.status !== "archived")
    .map((p) => ({ value: p.id, label: p.title }));

  const submit = form.handleSubmit((v) =>
    start(async () => {
      setError(null);
      const input = {
        title: v.title.trim(),
        description: v.description.trim(),
        priority: v.priority as Priority,
        ownerIds: v.ownerIds,
        deadline: v.deadline || null,
        dependsOnIds: v.dependsOnIds,
      };
      const r = project
        ? await updateProjectAction(campId, committeeId, project.id, input, project.version)
        : await createProjectAction(campId, committeeId, input);
      if (!r.ok) {
        if (r.problem.status === 412) setError("This project changed. Close the dialog to see the latest version, then try again.");
        else if (r.problem.status === 422) {
          const unmapped = applyServerErrors(form, r.problem);
          if (unmapped.length) setError(unmapped.join(" "));
        } else setError(r.problem.detail ?? "We couldn't save the project. Try again.");
        return;
      }
      toast.add({ title: project ? "Project updated" : "Project created", type: "success" });
      form.reset(defaults);
      onOpenChange(false);
      onSaved(r.data);
    }),
  );

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setError(null);
        onOpenChange(o);
      }}
      title={project ? "Edit project" : "New project"}
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <span className="inline-flex flex-col items-end gap-1">
            <Button onClick={submit} disabled={pending || !online}>
              {pending ? <Spinner aria-hidden /> : null}
              {project ? "Save project" : "Create project"}
            </Button>
            {!online ? <span className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to change the project.</span> : null}
          </span>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        noValidate
      >
        <FieldGroup>
          <TextField name="title" control={form.control} label="Title" />
          <TextareaField name="description" control={form.control} label="Description (optional)" rows={3} />
          <ToggleGroupField
            name="priority"
            control={form.control}
            label="Priority"
            options={[
              { value: "low", label: "Low" },
              { value: "medium", label: "Medium" },
              { value: "high", label: "High" },
            ]}
          />
          <PersonField name="ownerIds" control={form.control} label="Owners" people={people} multiple />
          <DateField name="deadline" control={form.control} label="Deadline (optional)" disabled={(d) => localDate(d) < today} />
          <ComboboxField
            name="dependsOnIds"
            control={form.control}
            label="Depends on (optional)"
            options={depOptions}
            multiple
            emptyText="No open projects to depend on"
          />
          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
}
