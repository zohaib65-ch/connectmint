"use server";

import { revalidatePath } from "next/cache";
import type { z } from "zod";
import { api, ApiError, type Session } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";
import type { PlannedCommittee, SetupStepKey } from "@/lib/api/domains/setup/types";
import {
  brandSchema,
  codeSchema,
  committeeSchema,
  createCampSchema,
  facilitySchema,
  financeSchema,
  inviteSchema,
  policySchema,
  schoolSchema,
  splitEmails,
} from "./schemas";

export type ActionResult<T = null> = { ok: true; data: T } | { ok: false; problem: Problem };

function fail(errors: { field: string; code: string; message: string }[]): ActionResult<never> {
  return { ok: false, problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", errors } };
}

const invalid = (error: z.ZodError) => fail(error.issues.map((i) => ({ field: i.path.join("."), code: i.code, message: i.message })));

async function run<T>(fn: (s: Session) => Promise<T>, revalidate?: string): Promise<ActionResult<T>> {
  try {
    const data = await fn(await getSession());
    if (revalidate) revalidatePath(revalidate, "layout");
    return { ok: true, data };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const campPath = (slug: string) => `/c/${slug}`;

// SET-01

export async function checkSlugAction(slug: string) {
  return run((s) => api.slugAvailability(s, slug));
}

export async function createCampAction(values: unknown) {
  const parsed = createCampSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run((s) => api.createCamp(s, parsed.data));
}

// Wizard steps

export async function setStepAction(campId: string, slug: string, step: SetupStepKey, status: "complete" | "skipped", version: number) {
  return run((s) => api.updateSetupStep(s, campId, { step, status }, version), campPath(slug));
}

// SET-02

export async function saveBrandAction(
  campId: string,
  slug: string,
  values: unknown,
  versions: { branding: number; profile: number; setup: number },
) {
  const parsed = brandSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const logoUploadId = v.logo.find((f) => f.status === "done" && f.uploadId)?.uploadId;
  return run(async (s) => {
    const color = v.brandColor.startsWith("#") ? v.brandColor : `#${v.brandColor}`;
    await api.setupUpdateBranding(s, campId, { brandColor: color.toUpperCase(), logoUploadId }, versions.branding);
    await api.updateCampProfile(
      s,
      campId,
      {
        displayName: v.displayName,
        tagline: v.tagline,
        about: v.about || undefined,
        welcomeMessage: v.welcomeMessage || undefined,
        contactEmail: v.contactEmail,
        contactPhone: v.contactPhone || undefined,
        address: v.address || undefined,
      },
      versions.profile,
    );
    await api.updateSetupStep(s, campId, { step: "brand", status: "complete" }, versions.setup);
    return null;
  }, campPath(slug));
}

// SET-03

export async function addFacilityAction(campId: string, slug: string, values: unknown) {
  const parsed = facilitySchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const { name, type, capacity } = parsed.data;
  return run((s) => api.setupAddFacility(s, campId, { name, type, capacity: Number(capacity) }), campPath(slug));
}

export async function savePlannedCommitteesAction(campId: string, slug: string, items: PlannedCommittee[], version: number) {
  for (const item of items) {
    const parsed = committeeSchema.safeParse(item);
    if (!parsed.success) return invalid(parsed.error);
  }
  return run((s) => api.updatePlannedCommittees(s, campId, items, version), campPath(slug));
}

export async function addPolicyAction(campId: string, slug: string, values: unknown) {
  const parsed = policySchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run((s) => api.setupAddPolicy(s, campId, parsed.data), campPath(slug));
}

export async function saveSchoolAction(campId: string, slug: string, values: unknown, version: number) {
  const parsed = schoolSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const { schools, termStart, termEnd } = parsed.data;
  return run(
    (s) =>
      api.setupUpdateSchool(
        s,
        campId,
        {
          schools: schools.map((x) => ({ ...x, contactEmail: x.contactEmail || undefined, website: x.website || undefined })),
          term: termStart && termEnd ? { startDate: termStart, endDate: termEnd } : undefined,
        },
        version,
      ),
    campPath(slug),
  );
}

export async function saveFinanceAction(campId: string, slug: string, values: unknown, version: number) {
  const parsed = financeSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  return run(async (s) => {
    let current = version;
    if (!v.hasFiscalYear && v.fiscalStart && v.fiscalEnd) {
      current = (await api.setupCreateFiscalYear(s, campId, { startDate: v.fiscalStart, endDate: v.fiscalEnd })).version;
    }
    return api.setupUpdateFinanceSettings(
      s,
      campId,
      { prohibitSelfApproval: v.prohibitSelfApproval, requireReceipts: v.requireReceipts },
      current,
    );
  }, campPath(slug));
}

// SET-04

export async function inviteAction(campId: string, slug: string, values: unknown) {
  const parsed = inviteSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  const emails = splitEmails(v.emails);
  if (emails.length > 50) return fail([{ field: "emails", code: "too_many", message: "Invite up to 50 people at a time." }]);
  return run(
    (s) =>
      api.setupInvite(s, campId, {
        invites: emails.map((email) => ({ email, role: v.role, houseNumber: v.houseNumber || undefined })),
        message: v.message || undefined,
      }),
    campPath(slug),
  );
}

export async function revokeInvitationAction(campId: string, slug: string, invitationId: string) {
  return run((s) => api.setupRevokeInvitation(s, campId, invitationId).then(() => null), campPath(slug));
}

export async function createCodeAction(campId: string, slug: string, values: unknown) {
  const parsed = codeSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  const v = parsed.data;
  return run(
    (s) =>
      api.setupCreateEnrollmentCode(s, campId, {
        label: v.label,
        maxUses: v.maxUses ? Number(v.maxUses) : undefined,
        expiresAt: v.expiresAt,
        requireAdminVerification: v.requireAdminVerification,
      }),
    campPath(slug),
  );
}

export async function revokeCodeAction(campId: string, slug: string, codeId: string) {
  return run((s) => api.setupRevokeEnrollmentCode(s, campId, codeId).then(() => null), campPath(slug));
}

// SET-05

export async function publishAction(campId: string, slug: string, idempotencyKey: string) {
  return run((s) => api.publishCamp(s, campId, idempotencyKey), campPath(slug));
}
