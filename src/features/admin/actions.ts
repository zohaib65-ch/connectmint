"use server";

// Server Actions for the admin, delegation, coordinator and billing screens (batch 10). One thin caller keeps the
// write surface in one place: the method must be on this list, the camp id is validated, and the service layer
// (mock or real API) checks permissions, versions and fields and answers with a problem.

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { CollabMintApi, Session } from "@/lib/api/contract";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const writable = [
  // ADM-02, ADM-03
  "adminUser",
  "saveUserRoles",
  "suspendUser",
  "restoreUser",
  "sendInvitations",
  "resendInvitation",
  "revokeInvitation",
  "createEnrollmentCode",
  "revokeEnrollmentCode",
  // ADM-04 … ADM-06
  "adminHousehold",
  "householdChildren",
  "addHousehold",
  "setPrimaryContact",
  "verifyHousehold",
  "moveHousehold",
  "deactivateHousehold",
  "reactivateHousehold",
  "addResident",
  "updateResident",
  "verifyResident",
  "moveResident",
  "deactivateResident",
  "reactivateResident",
  "startResidentImport",
  "residentImport",
  "residentImportRows",
  "commitResidentImport",
  "cancelResidentImport",
  "approveCorrection",
  "rejectCorrection",
  // ADM-07, ADM-08, ADM-10 … ADM-12, ADM-16
  "saveBranding",
  "publishArticle",
  "unpublishArticle",
  "archiveArticle",
  "articleRevisions",
  "adminArticle",
  "createArticle",
  "updateArticle",
  "addPolicyCategory",
  "renamePolicyCategory",
  "createSchoolItem",
  "updateSchoolItem",
  "publishSchoolItem",
  "archiveSchoolItem",
  "archiveCommittee",
  "restoreCommittee",
  "savePermissionMatrix",
  "staffListing",
  "decideStaffListing",
  // ADM-17 (Connect AI sources, batch 9 domain)
  "aiAddSource",
  "aiUpdateSource",
  "aiReindexSource",
  "aiDeleteSource",
  "aiSaveRetention",
  // ADM-18 … ADM-21
  "requestExport",
  "exportDownload",
  "auditEntry",
  "saveSecuritySettings",
  "signOutAll",
  "saveSsoSettings",
  "testSso",
  "saveCampSettings",
  // ADM-13 … ADM-15, COO-01/02
  "adminUsers",
  "appointDelegation",
  "assistantCandidates",
  "activateDelegation",
  "updateDelegation",
  "transferDelegation",
  "revokeDelegation",
  // BIL-01 … BIL-03
  "previewPlanChange",
  "changePlan",
  "cancelScheduledChange",
  "setAutoRenew",
  "applyCoupon",
  "removeCoupon",
  "billingPortal",
  "completePortal",
  "retryPayment",
  // ADM-24
  "exportConsolidated",
] as const satisfies readonly (keyof CollabMintApi)[];

type Name = (typeof writable)[number];
type Rest<F> = F extends (s: Session, campId: string, ...args: infer A) => unknown ? A : never;
type Data<F> = F extends (...args: never[]) => Promise<infer R> ? R : never;

const input = z.object({ name: z.enum(writable), campId: z.string().min(1).max(120), args: z.array(z.unknown()).max(6) });

/** Calls one camp-scoped service method as the signed-in user. */
export async function adminAction<N extends Name>(
  name: N,
  campId: string,
  ...args: Rest<CollabMintApi[N]>
): Promise<ActionResult<Data<CollabMintApi[N]>>> {
  const parsed = input.safeParse({ name, campId, args });
  if (!parsed.success)
    return { ok: false, problem: { status: 400, code: "bad_request", title: "Bad request", detail: "That request wasn't valid." } };
  try {
    const fn = api[parsed.data.name] as unknown as (s: Session, campId: string, ...a: unknown[]) => Promise<Data<CollabMintApi[N]>>;
    return { ok: true, data: await fn.call(api, await getSession(), parsed.data.campId, ...parsed.data.args) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}
