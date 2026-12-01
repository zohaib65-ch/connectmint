import "server-only";
import type { Session } from "../../contract";
import { ApiError } from "../../errors";
import { SESSION_COOKIE, get, post, request } from "../../http/core";
import type { OnboardingApi } from "./contract";
import type { InvitationAccepted, PendingMembership } from "./types";

const anon: Session = { token: null };

function sessionFrom(response: Response): string | undefined {
  return response.headers
    .getSetCookie()
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.split(";")[0]
    ?.split("=")[1];
}

export const onboardingHttp: OnboardingApi = {
  forgotPassword: (input) => post<void>(anon, "/auth/password/forgot", input),
  checkResetToken: (input) => post(anon, "/auth/password/reset/check", input),
  resetPassword: (input) => post<void>(anon, "/auth/password/reset", input),
  async register(input) {
    const { data, response } = await request<{ userId: string }>(anon, "POST", "/auth/register", input);
    const token = sessionFrom(response);
    if (!token)
      throw new ApiError({
        status: 502,
        code: "no_session",
        title: "Registration failed",
        detail: "The server didn't start a session. Try again.",
      });
    return { userId: data.userId, token };
  },
  verifyEmail: (s, input) => post<void>(s, "/auth/verification", input),
  resendVerification: (s) => post<void>(s, "/auth/verification/resend"),
  invitation: (s, token) => get(s, `/invitations/${encodeURIComponent(token)}`),
  async acceptInvitation(s, token, input) {
    const { data, response } = await request<InvitationAccepted>(s, "POST", `/invitations/${encodeURIComponent(token)}/accept`, input);
    return { ...data, token: sessionFrom(response) };
  },
  checkEnrollmentCode: (s, input) => post(s, "/enrollment-codes/check", input),
  redeemEnrollmentCode: (s, input) => post(s, "/enrollment-codes/redeem", input),
  async pendingMemberships(s) {
    const { items } = await get<{ items: (Omit<PendingMembership, "status"> & { status: string })[] }>(s, "/me/memberships");
    return items.filter((m): m is PendingMembership => m.status === "pending_verification");
  },
};
