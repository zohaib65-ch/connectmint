import "server-only";
import { get, patch, post, put } from "../../http/core";
import type { SetupApi } from "./contract";
import type { CampProfile, InvitationPage, Plan, WelcomeChecklist } from "./types";

const c = (campId: string) => `/camps/${encodeURIComponent(campId)}`;
const etag = (version: number) => `"${version}"`;

export const setupHttp: SetupApi = {
  plans: (s) => get<{ items: Plan[] }>(s, "/plans").then((r) => r.items),
  slugAvailability: (s, slug) => get(s, `/camps/slug-availability?slug=${encodeURIComponent(slug)}`),
  createCamp: (s, input) => post(s, "/camps", input),

  setupState: (s, campId) => get(s, `${c(campId)}/setup`),
  updateSetupStep: (s, campId, input, v) => patch(s, `${c(campId)}/setup`, input, etag(v)),
  updatePlannedCommittees: (s, campId, items, v) => put(s, `${c(campId)}/setup/planned-committees`, { items }, etag(v)),
  // TODO(http core): request() generates its own Idempotency-Key; a publish retry must reuse `key`. Needs an
  // idempotencyKey option in src/lib/api/http/core.ts (reported). Until then the key is unused here.
  publishCamp: (s, campId) => post(s, `${c(campId)}/setup/publish`, {}),

  campProfile: (s, campId) => get<{ profile: CampProfile }>(s, c(campId)).then((r) => r.profile),
  updateCampProfile: (s, campId, input, v) => patch(s, `${c(campId)}/profile`, input, etag(v)),
  setupBranding: (s, campId) => get(s, `${c(campId)}/branding`),
  setupUpdateBranding: (s, campId, input, v) => put(s, `${c(campId)}/branding`, input, etag(v)),

  setupAddFacility: (s, campId, input) => post(s, `${c(campId)}/facilities`, input),
  setupAddPolicy: (s, campId, input) => post(s, `${c(campId)}/policies`, { ...input, status: "draft" }),
  setupSchool: (s, campId) => get(s, `${c(campId)}/school`),
  setupUpdateSchool: (s, campId, input, v) => patch(s, `${c(campId)}/school`, input, etag(v)),
  setupFinanceSettings: (s, campId) => get(s, `${c(campId)}/finance/settings`),
  setupUpdateFinanceSettings: (s, campId, input, v) => patch(s, `${c(campId)}/finance/settings`, input, etag(v)),
  setupCreateFiscalYear: async (s, campId, input) => {
    await post(s, `${c(campId)}/finance/fiscal-years`, input);
    return get(s, `${c(campId)}/finance/settings`);
  },

  setupAssignableRoles: (s, campId) =>
    get<{ items: Awaited<ReturnType<SetupApi["setupAssignableRoles"]>> }>(s, `${c(campId)}/roles?assignable=true`).then((r) => r.items),
  setupInvitations: (s, campId, q) => {
    const params = new URLSearchParams();
    if (q.status) params.set("status", q.status);
    if (q.page) params.set("page", String(q.page));
    return get<InvitationPage>(s, `${c(campId)}/invitations?${params}`);
  },
  setupInvite: (s, campId, input) => post(s, `${c(campId)}/invitations`, input),
  setupRevokeInvitation: async (s, campId, invitationId) => {
    await post(s, `${c(campId)}/invitations/${encodeURIComponent(invitationId)}/revoke`);
  },
  setupEnrollmentCodes: (s, campId) =>
    get<{ items: Awaited<ReturnType<SetupApi["setupEnrollmentCodes"]>> }>(s, `${c(campId)}/enrollment-codes`).then((r) => r.items),
  setupCreateEnrollmentCode: (s, campId, input) => post(s, `${c(campId)}/enrollment-codes`, { ...input, role: "resident" }),
  setupRevokeEnrollmentCode: async (s, campId, codeId) => {
    await post(s, `${c(campId)}/enrollment-codes/${encodeURIComponent(codeId)}/revoke`);
  },

  onboardingState: (s, campId) => get(s, `${c(campId)}/me/onboarding`),
  updateOnboardingStep: (s, campId, input) => patch(s, `${c(campId)}/me/onboarding`, input),
  onboardingHousehold: (s, campId) => get(s, `${c(campId)}/me/household`),
  confirmHousehold: (s, campId, version) => post(s, `${c(campId)}/me/household/confirm`, { version }),
  onboardingCorrections: (s, campId) =>
    get<{ items: Awaited<ReturnType<SetupApi["onboardingCorrections"]>> }>(s, `${c(campId)}/me/household/corrections`).then((r) => r.items),
  onboardingRequestCorrection: (s, campId, input) => post(s, `${c(campId)}/me/household/corrections`, input),
  welcomeChecklist: (s, campId) => get<WelcomeChecklist>(s, `${c(campId)}/me/welcome-checklist`),
  completeWelcomeItem: (s, campId, key) => post(s, `${c(campId)}/me/welcome-checklist/${encodeURIComponent(key)}/complete`),
  dismissWelcomeChecklist: (s, campId) => post(s, `${c(campId)}/me/welcome-checklist/dismiss`),
};
