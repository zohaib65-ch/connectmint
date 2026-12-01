"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import type { SetupStepKey } from "@/lib/api/domains/setup/types";
import type { Problem } from "@/lib/api/problem";
import { setStepAction } from "../actions";

/** `Continue` / `Skip for now`: PATCH …/setup with the step's status, then go to the next step. */
export function useSetupStep(campId: string, slug: string, step: SetupStepKey, version: number, nextHref: string) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [which, setWhich] = useState<"complete" | "skipped" | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const go = (status: "complete" | "skipped") => {
    setWhich(status);
    startTransition(async () => {
      setProblem(null);
      const result = await setStepAction(campId, slug, step, status, version);
      if (result.ok) {
        router.push(nextHref);
        return;
      }
      if (result.problem.status === 412) router.refresh();
      setProblem(result.problem);
      toast.add({ title: "Step not saved", description: result.problem.detail ?? "Try again.", type: "error" });
    });
  };
  return {
    complete: () => go("complete"),
    skip: () => go("skipped"),
    completing: pending && which === "complete",
    skipping: pending && which === "skipped",
    problem,
  };
}
