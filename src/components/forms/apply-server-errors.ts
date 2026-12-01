import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import type { Problem } from "@/lib/api/problem";

/**
 * Maps a 422 problem's field errors onto the form and returns the messages that match no field,
 * so the caller can show them in an Alert above the actions. Focuses the first invalid field.
 */
export function applyServerErrors<T extends FieldValues>(form: UseFormReturn<T>, problem: Problem): string[] {
  const known = new Set(Object.keys(form.getValues()));
  const unmapped: string[] = [];
  let first: Path<T> | undefined;
  for (const error of problem.errors ?? []) {
    const root = error.field.split(".")[0] ?? error.field;
    if (known.has(root)) {
      const name = error.field as Path<T>;
      form.setError(name, { type: "server", message: error.message });
      first ??= name;
    } else {
      unmapped.push(error.message);
    }
  }
  if (first) form.setFocus(first);
  if (!problem.errors?.length && problem.detail) unmapped.push(problem.detail);
  return unmapped;
}
