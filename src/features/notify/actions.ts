"use server";

// Shared notification actions (M4 Batch 6): zod-validate, call `api`, revalidate every app's layout (the unread
// badge lives in each shell).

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
const side = z.object({ suite: z.enum(["campconnect", "homeconnect", "businessconnect"]), tenantId: id });
const hhmm = z.string().regex(/^\d{2}:\d{2}$/, "Choose a time.");

export async function notifyReadAction(input: unknown) {
  return run(async () => {
    const v = z.object({ side, ids: z.union([z.literal("all"), z.array(id).min(1).max(200)]) }).parse(input);
    return api.notifyMarkRead(await getSession(), v.side, v.ids);
  });
}

export async function notifyMuteAction(input: unknown) {
  return run(async () => {
    const v = z.object({ side, category: z.string().min(1).max(40), muted: z.boolean() }).parse(input);
    return api.notifyMuteCategory(await getSession(), v.side, v.category, v.muted);
  });
}

export async function notifyPrefsAction(input: unknown) {
  return run(async () => {
    const v = z
      .object({
        side,
        version: z.number().int().min(0),
        categories: z.array(z.object({ key: z.string().min(1).max(40), inApp: z.boolean(), push: z.boolean(), email: z.boolean() })).max(20),
        quietHours: z.object({ enabled: z.boolean(), start: hhmm, end: hhmm }),
        delivery: z.object({ mode: z.enum(["instant", "hourly", "daily"]), dailyAt: hhmm }),
      })
      .parse(input);
    const { side: s, version, ...rest } = v;
    return api.updateNotifyPrefs(await getSession(), s, rest, version);
  });
}

export async function revokeDeviceAction(input: unknown) {
  return run(async () => {
    const v = z.object({ deviceId: id }).parse(input);
    return api.revokeNotifyDevice(await getSession(), v.deviceId);
  });
}

export async function notifyTemplateAction(input: unknown) {
  return run(async () => {
    const v = z
      .object({
        side,
        templateId: id,
        version: z.number().int().min(0),
        title: z.string().trim().min(3, "Write a title (at least 3 characters).").max(120),
        body: z.string().trim().min(3, "Write the message (at least 3 characters).").max(400),
        enabled: z.boolean(),
      })
      .parse(input);
    const { side: s, templateId, version, ...rest } = v;
    return api.updateNotifyTemplate(await getSession(), s, templateId, rest, version);
  });
}

export async function notifyAutomationAction(input: unknown) {
  return run(async () => {
    const v = z.object({ side, automationId: id, version: z.number().int().min(0), enabled: z.boolean(), offsetHours: z.number().int().min(-720, "Choose up to 30 days before.").max(720, "Choose up to 30 days after.") }).parse(input);
    return api.updateNotifyAutomation(await getSession(), v.side, v.automationId, { enabled: v.enabled, offsetHours: v.offsetHours }, v.version);
  });
}
