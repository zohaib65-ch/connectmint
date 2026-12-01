"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { api, ApiError, type Session } from "@/lib/api";
import type { CorrectionField } from "@/lib/api/domains/setup/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import { correctionSchema, interestsSchema, privacySchema } from "@/features/profile-forms/schemas";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; problem: Problem };

async function run<T>(fn: (s: Session) => Promise<T>, slug: string): Promise<ActionResult<T>> {
  try {
    const data = await fn(await getSession());
    revalidatePath(`/c/${slug}`, "layout");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const invalid = (error: z.ZodError): ActionResult<never> => ({
  ok: false,
  problem: {
    status: 422,
    code: "validation_failed",
    title: "Check the highlighted fields",
    errors: error.issues.map((i) => ({ field: i.path.join("."), code: i.code, message: i.message })),
  },
});

export async function confirmHouseholdAction(campId: string, slug: string, version: number) {
  return run(async (s) => {
    await api.confirmHousehold(s, campId, version);
    await api.updateOnboardingStep(s, campId, { step: "household", status: "complete" });
    return null;
  }, slug);
}

/** Sends a correction and, during onboarding, marks the household step complete so the resident can continue. */
export async function requestCorrectionAction(
  campId: string,
  slug: string,
  values: unknown,
  // Accepted for parity with My Account's dialog; the onboarding endpoint has no idempotency header.
  _idempotencyKey: string,
  completeStep: boolean,
) {
  const parsed = correctionSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const { field, memberId, requestedValue, note } = parsed.data;
  return run(async (s) => {
    await api.onboardingRequestCorrection(s, campId, {
      field: field as CorrectionField,
      memberId: memberId || undefined,
      requestedValue: requestedValue || undefined,
      note: note || undefined,
    });
    if (completeStep) await api.updateOnboardingStep(s, campId, { step: "household", status: "complete" });
    return null;
  }, slug);
}

export async function savePrivacyAction(
  campId: string,
  slug: string,
  values: unknown,
  etags: { privacy: string; children: string | null },
  completeStep: boolean,
) {
  const parsed = privacySchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  return run(async (s) => {
    await api.updatePrivacySettings(
      s,
      campId,
      { directory: v.directory, fields: v.fields, messageAudience: v.messageAudience },
      etags.privacy,
    );
    if (etags.children !== null && v.children.length) await api.updateChildrenVisibility(s, campId, v.children, etags.children);
    if (completeStep) await api.updateOnboardingStep(s, campId, { step: "privacy", status: "complete" });
    return null;
  }, slug);
}

export async function saveInterestsAction(campId: string, slug: string, values: unknown, completeStep: boolean) {
  const parsed = interestsSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run(async (s) => {
    await api.updateMyInterests(s, campId, parsed.data.interests);
    if (completeStep) await api.updateOnboardingStep(s, campId, { step: "interests", status: "complete" });
    return null;
  }, slug);
}

export async function skipInterestsAction(campId: string, slug: string) {
  return run((s) => api.updateOnboardingStep(s, campId, { step: "interests", status: "skipped" }).then(() => null), slug);
}

export async function completeWelcomeItemAction(campId: string, slug: string, itemKey: string) {
  return run((s) => api.completeWelcomeItem(s, campId, itemKey), slug);
}
