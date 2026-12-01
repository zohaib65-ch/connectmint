"use server";

// Thin Server Actions for My Account: parse with zod, call `api`, hand problems back to the form.
// Every save here is online only and never queued (business rule 9).

import { redirect } from "next/navigation";
import type { z } from "zod";
import { api, ApiError, type Session } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { clearSession, getSession } from "@/lib/auth/session";
import type { ChildrenVisibility, PrivacySettings } from "@/lib/api/domains/privacy/types";
import type { CorrectionField, NotificationCategoryKey, NotificationPreferences } from "@/lib/api/domains/account/types";
import { correctionSchema, interestsSchema, privacySchema } from "@/features/profile-forms/schemas";
import { notificationSchema, passwordSchema, profileSchema } from "./schemas";

export type AccountResult<T = null> = { ok: true; data: T } | { ok: false; problem: Problem };

function invalid(error: z.ZodError): AccountResult<never> {
  return {
    ok: false,
    problem: {
      status: 422,
      code: "validation_failed",
      title: "Check the highlighted fields",
      errors: error.issues.map((i) => ({ field: i.path.join("."), code: i.code, message: i.message })),
    },
  };
}

async function run<T>(fn: (session: Session) => Promise<T>): Promise<AccountResult<T>> {
  try {
    return { ok: true, data: await fn(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

export async function saveProfileAction(campId: string, values: unknown) {
  const parsed = profileSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const { name, phone, bio, photo } = parsed.data;
  const uploaded = photo.find((f) => f.status === "done" && f.uploadId);
  return run(async (s) => {
    await api.updateProfile(s, campId, { name, phone, bio, ...(uploaded ? { avatarUploadId: uploaded.uploadId } : {}) });
    return null;
  });
}

export async function removePhotoAction(campId: string, name: string) {
  return run(async (s) => {
    const current = await api.profile(s);
    await api.updateProfile(s, campId, { name, phone: current.phone, bio: current.bio, avatarUploadId: null });
    return null;
  });
}

/**
 * Saves privacy and, for guardians, children's visibility, each with its own If-Match.
 * On 412 the caller refetches (router.refresh) and shows the "changed on another device" alert.
 */
export async function savePrivacyAction(
  campId: string,
  values: unknown,
  etags: { privacy: string; children: string | null },
): Promise<AccountResult<{ privacy: PrivacySettings; children: ChildrenVisibility | null }>> {
  const parsed = privacySchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const { children, ...settings } = parsed.data;
  return run(async (s) => {
    const privacy = await api.updatePrivacySettings(s, campId, settings, etags.privacy);
    const kids = etags.children !== null ? await api.updateChildrenVisibility(s, campId, children, etags.children) : null;
    return { privacy, children: kids };
  });
}

export async function saveInterestsAction(campId: string, values: unknown) {
  const parsed = interestsSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run((s) => api.updateMyInterests(s, campId, parsed.data.interests));
}

export async function saveNotificationPreferencesAction(
  campId: string,
  values: unknown,
  etag: string,
): Promise<AccountResult<NotificationPreferences>> {
  const parsed = notificationSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run((s) =>
    api.updateNotificationPreferences(
      s,
      campId,
      {
        categories: parsed.data.categories.map((c) => ({ ...c, key: c.key as NotificationCategoryKey })),
        quietHours: parsed.data.quietHours,
      },
      etag,
    ),
  );
}

export async function addPushSubscriptionAction(input: { endpoint: string; p256dh?: string; auth?: string }) {
  if (typeof input?.endpoint !== "string" || !input.endpoint)
    return {
      ok: false,
      problem: {
        status: 422,
        code: "validation_failed",
        title: "No subscription",
        detail: "The browser didn't return a push subscription. Try again.",
      },
    };
  return run(async (s) => {
    await api.addPushSubscription(s, input);
    return null;
  });
}

export async function removePushSubscriptionAction(endpoint: string) {
  return run(async (s) => {
    await api.removePushSubscription(s, endpoint);
    return null;
  });
}

export async function unmuteAction(campId: string, muteId: string) {
  return run(async (s) => {
    await api.unmute(s, campId, muteId);
    return null;
  });
}

export async function requestCorrectionAction(campId: string, values: unknown, idempotencyKey: string) {
  const parsed = correctionSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const { field, memberId, requestedValue, note } = parsed.data;
  return run((s) =>
    api.requestCorrection(
      s,
      campId,
      {
        field: field as CorrectionField,
        memberId: memberId || undefined,
        requestedValue: requestedValue || undefined,
        note: note || undefined,
      },
      idempotencyKey,
    ),
  );
}

export async function withdrawCorrectionAction(campId: string, correctionId: string) {
  return run(async (s) => {
    await api.withdrawCorrection(s, campId, correctionId);
    return null;
  });
}

export async function changePasswordAction(values: unknown) {
  const parsed = passwordSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run(async (s) => {
    await api.changePassword(s, { currentPassword: parsed.data.currentPassword, newPassword: parsed.data.newPassword });
    return null;
  });
}

export async function revokeSessionAction(sessionId: string) {
  return run(async (s) => {
    await api.revokeSession(s, sessionId);
    return null;
  });
}

export async function revokeOtherSessionsAction() {
  return run((s) => api.revokeOtherSessions(s));
}

export async function leaveCommunityAction(campId: string) {
  return run(async (s) => {
    await api.leaveCommunity(s, campId);
    return null;
  });
}

/** DELETE /auth/sessions/current; the client clears caches and the outbox first. */
export async function accountSignOutAction(): Promise<void> {
  const session = await getSession();
  await api.signOut(session).catch(() => undefined);
  await clearSession();
  redirect("/login");
}
