"use server";

// Thin Server Actions over the maintenance service layer. Never optimistic: each returns the server's answer.

import { api, ApiError } from "@/lib/api";
import type {
  AccessTimes,
  EditRequestInput,
  NewRequestInput,
  Priority,
  RequestStatus,
  RoutingRuleInput,
  ScheduledVisit,
  Urgency,
} from "@/lib/api/domains/maintenance/types";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

async function call<T>(fn: (s: Awaited<ReturnType<typeof getSession>>) => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn(await getSession()) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

const str = (v: unknown, max = 200) => typeof v === "string" && v.length > 0 && v.length <= max;
function bad(): ActionResult<never> {
  return {
    ok: false,
    problem: {
      status: 422,
      code: "validation_failed",
      title: "Check the highlighted fields",
      detail: "Something in the form isn't valid.",
    },
  };
}

export async function createRequestAction(campId: string, input: NewRequestInput, key: string) {
  if (!str(campId, 64) || !str(key, 80)) return bad();
  return call((s) => api.createMaintenanceRequest(s, campId, input, key));
}

export async function editRequestAction(campId: string, id: string, input: EditRequestInput, version: number) {
  if (!str(campId, 64) || !str(id, 64)) return bad();
  return call((s) => api.editMaintenanceRequest(s, campId, id, input, version));
}

export async function cancelRequestAction(campId: string, id: string, version: number) {
  return call((s) => api.cancelMaintenanceRequest(s, campId, id, version));
}

export async function statusAction(
  campId: string,
  id: string,
  input: { to: RequestStatus; note?: string; photoUploadIds: string[] },
  version: number,
) {
  return call((s) => api.updateMaintenanceStatus(s, campId, id, input, version));
}

export async function assignAction(campId: string, id: string, input: { assigneeId: string | null; note?: string }, version: number) {
  return call((s) => api.assignMaintenanceRequest(s, campId, id, input, version));
}

export async function bulkAssignAction(
  campId: string,
  input: { assigneeId: string; note?: string; items: { requestId: string; version: number }[] },
) {
  return call((s) => api.bulkAssignMaintenance(s, campId, input));
}

export async function triageAction(
  campId: string,
  id: string,
  input: { priority?: Priority; scheduledVisit?: ScheduledVisit | null; escalated?: false },
  version: number,
) {
  return call((s) => api.triageMaintenanceRequest(s, campId, id, input, version));
}

export async function escalateAction(campId: string, id: string, reason: string, version: number) {
  return call((s) => api.escalateMaintenanceRequest(s, campId, id, reason, version));
}

export async function reopenAction(campId: string, id: string, reason: string, version: number) {
  return call((s) => api.reopenMaintenanceRequest(s, campId, id, reason, version));
}

export async function confirmResolvedAction(campId: string, id: string, version: number) {
  return call((s) => api.confirmMaintenanceResolved(s, campId, id, version));
}

export async function closeAction(campId: string, id: string, version: number) {
  return call((s) => api.closeMaintenanceRequest(s, campId, id, undefined, version));
}

export async function sendMessageAction(
  campId: string,
  id: string,
  input: { visibility: "resident" | "internal"; body: string; attachmentUploadIds: string[] },
  key: string,
) {
  if (!str(key, 80)) return bad();
  return call((s) => api.sendMaintenanceMessage(s, campId, id, input, key));
}

export async function addPhotosAction(campId: string, id: string, photoUploadIds: string[]) {
  return call((s) => api.addMaintenancePhotos(s, campId, id, photoUploadIds));
}

// Routing (MNT-06)

export async function saveRuleAction(campId: string, ruleId: string | null, input: RoutingRuleInput, version: number) {
  return call((s) => (ruleId ? api.updateRoutingRule(s, campId, ruleId, input, version) : api.createRoutingRule(s, campId, input)));
}
export async function deleteRuleAction(campId: string, ruleId: string, version: number) {
  return call((s) => api.deleteRoutingRule(s, campId, ruleId, version));
}
export async function reorderRulesAction(campId: string, ruleIds: string[], version: number) {
  return call((s) => api.reorderRoutingRules(s, campId, ruleIds, version));
}
export async function testMatchAction(
  campId: string,
  input: { categoryId: string; location: { type: "house" | "common"; areaId?: string }; urgency: Urgency },
) {
  return call((s) => api.testRoutingMatch(s, campId, input));
}
export async function testEmailAction(campId: string, ruleId: string) {
  return call((s) => api.sendRoutingTestEmail(s, campId, ruleId));
}
export async function addRecipientAction(campId: string, input: { name: string; email: string }) {
  return call((s) => api.createRoutingRecipient(s, campId, input));
}
export async function addInboxAction(campId: string, input: { label: string; email: string; useAsReplyTo: boolean }) {
  return call((s) => api.createRoutingInbox(s, campId, input));
}
export async function setDisabledAction(campId: string, kind: "recipient" | "inbox", id: string, disabled: boolean, version: number) {
  return call<unknown>((s) =>
    kind === "recipient"
      ? api.updateRoutingRecipient(s, campId, id, { disabled }, version)
      : api.updateRoutingInbox(s, campId, id, { disabled }, version),
  );
}
export async function removeTargetAction(campId: string, kind: "recipient" | "inbox", id: string, version: number) {
  return call((s) =>
    kind === "recipient" ? api.deleteRoutingRecipient(s, campId, id, version) : api.deleteRoutingInbox(s, campId, id, version),
  );
}
export async function resendVerificationAction(campId: string, kind: "recipient" | "inbox", id: string) {
  return call((s) => (kind === "recipient" ? api.resendRecipientVerification(s, campId, id) : api.resendInboxVerification(s, campId, id)));
}
export async function retryDeliveryAction(campId: string, id: string) {
  return call((s) => api.retryRoutingDelivery(s, campId, id));
}

// Deep links (MNT-08)

export async function acknowledgeLinkAction(token: string) {
  if (!str(token, 120)) return bad();
  return call((s) => api.acknowledgeMaintenanceLink(s, token));
}
export async function confirmLinkAction(token: string) {
  if (!str(token, 120)) return bad();
  return call((s) => api.confirmMaintenanceLink(s, token));
}

export type { AccessTimes };
