"use server";

import { cookies } from "next/headers";
import { ADMIN_LOGINS, type AdminPortal } from "./lib/admin-login";
import { redirect } from "next/navigation";
import { api, ApiError, mock } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { clearSession, getSession, LAST_CAMP_COOKIE, SESSION_COOKIE } from "@/lib/auth/session";
import type { EnrollmentCheck, EnrollmentRedeemed } from "@/lib/api/domains/onboarding/types";
import { safeAuthNext, verifyPath } from "./lib/next";
import { serverProblem } from "./lib/problems";
import { routeAfterSignIn } from "./lib/routing";
import {
  codeSchema,
  forgotSchema,
  houseSchema,
  inviteRegisterSchema,
  newPassword,
  otpSchema,
  registerSchema,
  signInSchema,
} from "./schemas";
import type { z } from "zod";

export type ActionResult<T = undefined> = { ok: true; to?: string; data?: T } | { ok: false; problem: Problem };

const secure = process.env.NODE_ENV === "production";

/** Rule 7: "Keep me signed in" keeps the cookie for 30 days; otherwise it ends with the browser session. */
async function startSession(token: string, remember = true) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    ...(remember ? { maxAge: 60 * 60 * 24 * 30 } : {}),
  });
}

function invalid(error: z.ZodError): ActionResult<never> {
  return {
    ok: false,
    problem: {
      status: 422,
      code: "validation_failed",
      title: "Check the highlighted fields",
      errors: error.issues.map((i) => ({ field: String(i.path[0]), code: i.code, message: i.message })),
    },
  };
}

/** Maps ApiError to its problem and anything else (no response) to a 503 problem. Lets redirects through. */
async function run<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    console.warn("Auth action failed", error instanceof Error ? error.message : error);
    return { ok: false, problem: serverProblem() };
  }
}

// AUTH-01
export async function signInAction(values: unknown, next: string | null): Promise<ActionResult> {
  const parsed = signInSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run(async () => {
    const { email, password, remember } = parsed.data;
    const { token, requiresVerification } = await api.signIn({ email, password, remember: Boolean(remember) });
    await startSession(token, Boolean(remember));
    if (requiresVerification) return { ok: true, to: verifyPath(next) };
    return { ok: true, to: await routeAfterSignIn({ token }, next) };
  });
}

/** Mock mode only: sign in as one of the seeded test accounts. */
export async function signInAsAction(key: string, next: string | null): Promise<ActionResult> {
  if (!mock)
    return {
      ok: false,
      problem: { status: 403, code: "forbidden", title: "Not available", detail: "Demo accounts only exist in demo mode." },
    };
  const { token } = await mock.signInAs(key);
  await startSession(token);
  (await cookies()).delete(LAST_CAMP_COOKIE);
  redirect(await routeAfterSignIn({ token }, next));
}

export async function signOutAction(): Promise<void> {
  const session = await getSession();
  await api.signOut(session).catch(() => undefined);
  await clearSession();
  redirect("/login");
}

/** Platform console sign-out: back to /platform/login. */
export async function platformSignOutAction(): Promise<void> {
  const session = await getSession();
  await api.signOut(session).catch(() => undefined);
  await clearSession();
  redirect("/platform/login");
}

/** Signs out without leaving the page (AUTH-04 email mismatch, AUTH-08). */
export async function signOutQuietAction(): Promise<ActionResult> {
  return run(async () => {
    const session = await getSession();
    await api.signOut(session);
    await clearSession();
    return { ok: true };
  });
}

// AUTH-02
export async function forgotPasswordAction(values: unknown): Promise<ActionResult> {
  const parsed = forgotSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run(async () => {
    await api.forgotPassword({ email: parsed.data.email });
    return { ok: true };
  });
}

// AUTH-03
export async function checkResetTokenAction(token: string): Promise<ActionResult<{ expiresAt: string }>> {
  return run(async () => ({ ok: true, data: await api.checkResetToken({ token }) }));
}

export async function resetPasswordAction(token: string, password: unknown): Promise<ActionResult> {
  const parsed = newPassword.safeParse(password);
  if (!parsed.success)
    return {
      ok: false,
      problem: {
        status: 422,
        code: "validation_failed",
        title: "Check the password",
        errors: [{ field: "password", code: "invalid", message: parsed.error.issues[0]?.message ?? "Use at least 12 characters." }],
      },
    };
  return run(async () => {
    await api.resetPassword({ token, password: parsed.data });
    return { ok: true, to: "/login" };
  });
}

// AUTH-05 and AUTH-06
export async function registerAction(values: unknown, next: string | null): Promise<ActionResult> {
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run(async () => {
    const { token } = await api.register(parsed.data);
    await startSession(token);
    return { ok: true, to: verifyPath(next) };
  });
}

// AUTH-07
export async function verifyEmailAction(values: unknown, next: string | null): Promise<ActionResult> {
  const parsed = otpSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run(async () => {
    const session = await getSession();
    await api.verifyEmail(session, { code: parsed.data.code });
    return { ok: true, to: await routeAfterSignIn(session, safeAuthNext(next)) };
  });
}

export async function resendVerificationAction(): Promise<ActionResult> {
  return run(async () => {
    await api.resendVerification(await getSession());
    return { ok: true };
  });
}

export async function differentEmailAction(): Promise<void> {
  const session = await getSession();
  await api.signOut(session).catch(() => undefined);
  await clearSession();
  redirect("/register");
}

// AUTH-04
export async function acceptInvitationAction(token: string, values: unknown | null): Promise<ActionResult<{ campName: string }>> {
  let input: { name?: string; password?: string } = {};
  if (values !== null) {
    const parsed = inviteRegisterSchema.safeParse(values);
    if (!parsed.success) return invalid(parsed.error);
    input = { name: parsed.data.name, password: parsed.data.password };
  }
  return run(async () => {
    const session = values === null ? await getSession() : { token: null };
    const result = await api.acceptInvitation(session, token, input);
    if (result.token) await startSession(result.token);
    return { ok: true, to: `/c/${result.campSlug}/home`, data: { campName: result.campName } };
  });
}

// AUTH-05
export async function checkCodeAction(values: unknown): Promise<ActionResult<EnrollmentCheck>> {
  const parsed = codeSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  return run(async () => ({ ok: true, data: await api.checkEnrollmentCode(await getSession(), { code: parsed.data.code }) }));
}

export async function redeemCodeAction(code: string, values: unknown): Promise<ActionResult<EnrollmentRedeemed>> {
  const parsedCode = codeSchema.safeParse({ code });
  const parsed = houseSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  if (!parsedCode.success) return invalid(parsedCode.error);
  return run(async () => {
    const data = await api.redeemEnrollmentCode(await getSession(), { code: parsedCode.data.code, houseNumber: parsed.data.houseNumber });
    return { ok: true, data, to: data.status === "active" ? `/c/${data.campSlug}/home` : undefined };
  });
}

/** Mock mode only: rebuild the in-memory demo data. */
export async function resetDemoAction(): Promise<ActionResult> {
  if (!mock)
    return {
      ok: false,
      problem: { status: 403, code: "forbidden", title: "Not available", detail: "Demo data only exists in demo mode." },
    };
  mock.reset();
  return { ok: true };
}

/** Admin sign-in (/platform/login): one fixed platform admin account; anyone else is refused. */
export async function adminSignInAction(portal: AdminPortal, values: unknown): Promise<ActionResult> {
  const login = ADMIN_LOGINS[portal];
  const parsed = signInSchema.safeParse(values);
  if (!parsed.success) return invalid(parsed.error);
  if (parsed.data.email.trim().toLowerCase() !== login.email)
    return {
      ok: false,
      problem: { status: 401, code: "not_admin", title: "Not an admin account", detail: "That email and password don't match the admin account." },
    };
  return run(async () => {
    const { token } = await api.signIn({ email: parsed.data.email, password: parsed.data.password, remember: false });
    await startSession(token, false);
    return { ok: true, to: login.to };
  });
}
