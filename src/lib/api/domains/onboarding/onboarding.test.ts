import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "../../errors";
import { mockApi, mockControls } from "../../mock";

const anon = { token: null };
const status = (p: Promise<unknown>) =>
  p.then(
    () => 200,
    (e: unknown) => (e instanceof ApiError ? e.status : 500),
  );
const code = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: unknown) => (e instanceof ApiError ? e.problem.code : "error"),
  );

beforeEach(() => mockControls.reset());

describe("sign-in errors", () => {
  it("locked 423, throttled 429 with retryAfter, unverified flagged", async () => {
    expect(await status(mockApi.signIn({ email: "bilal.qureshi@alder.example", password: "x" }))).toBe(423);
    const err = await mockApi.signIn({ email: "sofia.marin@alder.example", password: "x" }).catch((e: ApiError) => e);
    expect((err as ApiError).status).toBe(429);
    expect((err as ApiError).problem.current).toEqual({ retryAfter: 120 });
    const r = await mockApi.signIn({ email: "tariq.aziz@example.com", password: "connectmint-demo" });
    expect(r.requiresVerification).toBe(true);
  });
});

describe("password reset", () => {
  it("valid, expired, used, unknown, breached, then single use", async () => {
    expect(await status(mockApi.checkResetToken({ token: "reset-valid-3h8k" }))).toBe(200);
    expect(await status(mockApi.checkResetToken({ token: "reset-expired-7d2m" }))).toBe(410);
    expect(await status(mockApi.checkResetToken({ token: "reset-used-5q9w" }))).toBe(409);
    expect(await status(mockApi.checkResetToken({ token: "nope" }))).toBe(404);
    expect(await code(mockApi.resetPassword({ token: "reset-valid-3h8k", password: "password1234" }))).toBe("weak_password");
    await mockApi.resetPassword({ token: "reset-valid-3h8k", password: "a quiet harbour at dawn" });
    expect(await status(mockApi.resetPassword({ token: "reset-valid-3h8k", password: "a quiet harbour at dawn" }))).toBe(409);
    expect(await status(mockApi.signIn({ email: "lena.fischer@example.com", password: "a quiet harbour at dawn" }))).toBe(200);
  });
  it("forgot password: fourth request within 10 minutes is 429", async () => {
    for (let i = 0; i < 3; i++) await mockApi.forgotPassword({ email: "someone@example.com" });
    expect(await status(mockApi.forgotPassword({ email: "someone@example.com" }))).toBe(429);
  });
});

describe("registration and verification", () => {
  it("registers, rejects taken email, verifies with 246810", async () => {
    expect(
      await code(
        mockApi.register({ name: "Aiko", email: "noor.haddad@alder.example", password: "long enough password", acceptTerms: true }),
      ),
    ).toBe("email_taken");
    const { token } = await mockApi.register({
      name: "Ines Duarte",
      email: "ines.duarte@example.com",
      password: "long enough password",
      acceptTerms: true,
    });
    const s = { token };
    expect((await mockApi.me(s)).verified).toBe(false);
    expect(await code(mockApi.verifyEmail(s, { code: "111111" }))).toBe("invalid_code");
    await mockApi.verifyEmail(s, { code: "246810" });
    expect((await mockApi.me(s)).verified).toBe(true);
  });
  it("expired code is 410 until a new code is sent", async () => {
    const { token } = await mockApi.signIn({ email: "chen.wei@example.com", password: "connectmint-demo" });
    expect(await status(mockApi.verifyEmail({ token }, { code: "246810" }))).toBe(410);
    await mockApi.resendVerification({ token });
    expect(await status(mockApi.verifyEmail({ token }, { code: "246810" }))).toBe(200);
  });
});

describe("invitations (tests 1, 15)", () => {
  it("states: valid, expired, used, revoked", async () => {
    const inv = await mockApi.invitation(anon, "inv-resident-8k2p");
    expect(inv.camp.name).toBe("Birch Hollow");
    expect(inv.household?.houseNumber).toBe("27");
    expect(inv.invitedEmail).toBe("h•••@birch.example");
    expect(await status(mockApi.invitation(anon, "inv-expired-9c1x"))).toBe(410);
    expect(await status(mockApi.invitation(anon, "inv-used-5t3w"))).toBe(409);
    expect(await status(mockApi.invitation(anon, "inv-revoked-1z4r"))).toBe(404);
  });
  it("new account accepts once; existing email needs sign-in; mismatch is 409", async () => {
    const r = await mockApi.acceptInvitation(anon, "inv-resident-8k2p", { name: "Hannah Whitfield", password: "long enough password" });
    expect(r.campSlug).toBe("birch");
    expect((await mockApi.memberships({ token: r.token! })).map((m) => m.slug)).toEqual(["birch"]);
    expect(await status(mockApi.invitation(anon, "inv-resident-8k2p"))).toBe(409);
    expect(await code(mockApi.acceptInvitation(anon, "inv-existing-2h6d", { name: "Noor", password: "long enough password" }))).toBe(
      "account_exists",
    );
    const daniel = await mockControls.signInAs("multiRole");
    expect(await code(mockApi.acceptInvitation(daniel, "inv-existing-2h6d", {}))).toBe("email_mismatch");
  });
  it("accepting camp B leaves camp A untouched", async () => {
    const noor = await mockControls.signInAs("resident");
    const before = await mockApi.access(noor, "camp_alder");
    await mockApi.acceptInvitation(noor, "inv-existing-2h6d", {});
    expect((await mockApi.memberships(noor)).map((m) => m.slug).sort()).toEqual(["alder", "birch"]);
    expect((await mockApi.access(noor, "camp_alder")).roles).toEqual(before.roles);
  });
});

describe("enrollment codes", () => {
  it("check states", async () => {
    expect((await mockApi.checkEnrollmentCode(anon, { code: "alder-join-2026" })).camp.name).toBe("Alder Grove");
    expect(await status(mockApi.checkEnrollmentCode(anon, { code: "ALDER-SPRING25" }))).toBe(410);
    expect(await status(mockApi.checkEnrollmentCode(anon, { code: "BIRCH-OPEN-DAY" }))).toBe(409);
    expect(await status(mockApi.checkEnrollmentCode({ token: "t" }, { code: "WRONG-1" }))).toBe(404);
  });
  it("five wrong codes in a row is 429", async () => {
    const s = { token: "rate-test" };
    for (let i = 0; i < 4; i++) await status(mockApi.checkEnrollmentCode(s, { code: "WRONG-CODE" }));
    expect(await status(mockApi.checkEnrollmentCode(s, { code: "WRONG-CODE" }))).toBe(429);
  });
  it("redeem: house errors, active, pending, already member", async () => {
    const { token } = await mockApi.register({
      name: "Rania Haddad",
      email: "rania@example.com",
      password: "long enough password",
      acceptTerms: true,
    });
    const s = { token };
    expect(await status(mockApi.redeemEnrollmentCode(s, { code: "ALDER-JOIN-2026", houseNumber: "214" }))).toBe(403);
    await mockApi.verifyEmail(s, { code: "246810" });
    expect(await status(mockApi.redeemEnrollmentCode(s, { code: "ALDER-JOIN-2026", houseNumber: "999" }))).toBe(422);
    expect(await status(mockApi.redeemEnrollmentCode(s, { code: "ALDER-H305", houseNumber: "214" }))).toBe(422);
    expect((await mockApi.redeemEnrollmentCode(s, { code: "ALDER-JOIN-2026", houseNumber: "214" })).status).toBe("active");
    expect(await code(mockApi.redeemEnrollmentCode(s, { code: "ALDER-JOIN-2026", houseNumber: "214" }))).toBe("already_member");
    expect((await mockApi.redeemEnrollmentCode(s, { code: "BIRCH-NEWHOME", houseNumber: "12" })).status).toBe("pending_verification");
    expect((await mockApi.pendingMemberships(s)).map((p) => p.name)).toEqual(["Birch Hollow"]);
    // The pending membership is listed with its status, and can't be opened yet.
    expect((await mockApi.memberships(s)).map((m) => [m.slug, m.membershipStatus])).toEqual([
      ["alder", "active"],
      ["birch", "pending_verification"],
    ]);
    expect(await status(mockApi.campBySlug(s, "birch"))).toBe(404);
  });
});
