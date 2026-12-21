"use server";

// Thin callers of the Connect Marketplace service layer (M4 Batch 5): zod-validate, call `api`, return the data or the
// problem, then revalidate every suite (a step on one side shows on the other).

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

async function run<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await call();
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, problem: e.problem };
    if (e instanceof z.ZodError)
      return { ok: false, problem: { status: 422, code: "validation_failed", title: "Check the highlighted fields", errors: e.issues.map((i) => ({ field: String(i.path[0] ?? "form"), code: i.code, message: i.message })) } };
    throw e;
  }
}

const id = z.string().min(1).max(120);
const key = z.string().min(8).max(80);
const ver = z.number().int().min(0);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.");
const side = z.object({ suite: z.enum(["campconnect", "homeconnect", "businessconnect", "platform"]), tenantId: id });
const action = z.enum(["submit_quote", "decline", "cancel", "approve_quote", "decline_quote", "assign", "start", "post_update", "complete", "verify", "send_invoice", "record_payment", "close_budget", "review"]);

export async function createConnectRequestAction(input: unknown) {
  return run(async () => {
    const v = z
      .object({
        side,
        key,
        providerSlug: z.string().regex(/^[a-z0-9-]{1,60}$/),
        kind: z.enum(["event_vendor", "resident", "household"]),
        title: z.string().trim().min(3, "Give the request a short title.").max(100),
        category: z.string().max(40),
        details: z.string().trim().min(10, "Describe what you need (at least 10 characters).").max(1000),
        scope: z.array(z.string().trim().min(1).max(80)).min(1, "List at least one thing in scope.").max(12),
        preferredDate: date,
        recurring: z.enum(["weekly", "fortnightly", "monthly"]).nullable(),
        address: z.string().max(200).optional(),
        event: z.object({ title: z.string().max(100), date: z.union([date, z.literal("")]), budgetMinor: z.number().int().min(0) }).optional(),
        consent: z.boolean(),
      })
      .parse(input);
    const { side: s, key: k, ...rest } = v;
    return api.createConnectRequest(await getSession(), s, { ...rest, event: rest.event ? { ...rest.event, date: rest.event.date || rest.preferredDate } : undefined }, k);
  });
}

export async function connectStepAction(input: unknown) {
  return run(async () => {
    const v = z
      .object({
        side,
        requestId: id,
        action,
        version: ver,
        key,
        amountMinor: z.number().int().min(0).optional(),
        note: z.string().max(500).optional(),
        validDays: z.number().int().min(1).max(60).optional(),
        date: z.union([date, z.literal("")]).optional(),
        start: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        end: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        staffIds: z.array(id).max(10).optional(),
        resourceIds: z.array(id).max(10).optional(),
        text: z.string().max(500).optional(),
        shared: z.boolean().optional(),
        rating: z.number().int().min(0).max(5).optional(),
        method: z.string().max(40).optional(),
      })
      .parse(input);
    const { side: s, requestId, action: a, version, key: k, ...step } = v;
    return api.connectRequestStep(await getSession(), s, requestId, a, { ...step, date: step.date || undefined }, version, k);
  });
}

export async function reportProviderAction(input: unknown) {
  return run(async () => {
    const v = z.object({ side, slug: z.string().regex(/^[a-z0-9-]{1,60}$/), reason: z.string().max(300) }).parse(input);
    return api.reportConnectProvider(await getSession(), v.side, v.slug, v.reason);
  });
}

export async function revokeGrantAction(input: unknown) {
  return run(async () => {
    const v = z.object({ side, grantId: id, reason: z.string().max(200), version: ver }).parse(input);
    return api.revokeConnectGrant(await getSession(), v.side, v.grantId, v.reason, v.version);
  });
}

export async function moderateListingAction(input: unknown) {
  return run(async () => {
    const v = z.object({ side, providerId: id, audience: id, action: z.enum(["approve", "hide", "dismiss_reports", "verify", "reject_verification"]), version: ver }).parse(input);
    return api.moderateConnectListing(await getSession(), v.side, v.providerId, v.audience, v.action, v.version);
  });
}

export async function updateMarketProfileAction(input: unknown) {
  return run(async () => {
    const v = z
      .object({
        businessId: id,
        version: ver,
        categories: z.array(z.string().max(40)).max(9),
        visibility: z.array(z.enum(["campconnect", "homeconnect"])).max(2),
        photos: z.array(z.string().max(80)).max(10),
        kind: z.enum(["company", "agency", "sole_trader"]),
      })
      .parse(input);
    return api.updateConnectProfile(await getSession(), v.businessId, { categories: v.categories, visibility: v.visibility, photos: v.photos, kind: v.kind }, v.version);
  });
}

export async function requestVerificationAction(businessId: string) {
  return run(async () => api.requestConnectVerification(await getSession(), id.parse(businessId)));
}

export async function linkTransportAction(input: unknown) {
  return run(async () => {
    const v = z.object({ campId: id, key, routeId: z.string().max(60), providerSlug: z.string().max(60), consent: z.boolean() }).parse(input);
    return api.linkConnectTransport(await getSession(), v.campId, { routeId: v.routeId, providerSlug: v.providerSlug, consent: v.consent }, v.key);
  });
}

export async function assignTransportAction(input: unknown) {
  return run(async () => {
    const v = z.object({ businessId: id, linkId: id, driverId: z.string().max(120), vehicleId: z.string().max(120), version: ver }).parse(input);
    return api.assignConnectTransport(await getSession(), v.businessId, v.linkId, { driverId: v.driverId, vehicleId: v.vehicleId }, v.version);
  });
}

export async function logMaintenanceAction(input: unknown) {
  return run(async () => {
    const v = z.object({ businessId: id, vehicleId: id, kind: z.string().max(30), note: z.string().max(300), nextService: date, status: z.enum(["ok", "due", "off_road"]), version: ver }).parse(input);
    return api.logConnectMaintenance(await getSession(), v.businessId, v.vehicleId, { kind: v.kind, note: v.note, nextService: v.nextService, status: v.status }, v.version);
  });
}
