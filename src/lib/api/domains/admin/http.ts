import "server-only";
import type { Session } from "../../contract";
import { del, get, patch, post, put, request } from "../../http/core";
import type { AdminApi } from "./contract";

const c = (campId: string) => `/camps/${encodeURIComponent(campId)}/admin`;
const e = encodeURIComponent;
const qs = (q: Record<string, unknown>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== "" && v !== null) p.set(k, String(v));
  return p.size ? `?${p}` : "";
};
const postIf = <T>(s: Session, path: string, body: unknown, version: number) =>
  request<T>(s, "POST", path, body, String(version)).then((r) => r.data);

export const adminHttp: AdminApi = {
  adminOverview: (s, campId) => get(s, `${c(campId)}/overview`),
  adminHeadcount: (s, campId) => get(s, `${c(campId)}/headcount`),

  adminUsers: (s, campId, q) => get(s, `${c(campId)}/users${qs(q)}`),
  adminUser: (s, campId, id) => get(s, `${c(campId)}/users/${e(id)}`),
  assignableRoles: (s, campId) => get(s, `${c(campId)}/roles`),
  saveUserRoles: (s, campId, id, roles, version) => put(s, `${c(campId)}/users/${e(id)}/roles`, { roles }, String(version)),
  suspendUser: (s, campId, id, reason) => post(s, `${c(campId)}/users/${e(id)}/suspend`, { reason }),
  restoreUser: (s, campId, id) => post(s, `${c(campId)}/users/${e(id)}/restore`),

  invitations: (s, campId, q) => get(s, `${c(campId)}/invitations${qs(q)}`),
  sendInvitations: (s, campId, input) => post(s, `${c(campId)}/invitations`, input),
  resendInvitation: (s, campId, id) => post(s, `${c(campId)}/invitations/${e(id)}/resend`),
  revokeInvitation: (s, campId, id) => post(s, `${c(campId)}/invitations/${e(id)}/revoke`),
  enrollmentCodes: (s, campId) => get(s, `${c(campId)}/enrollment-codes`),
  createEnrollmentCode: (s, campId, input) => post(s, `${c(campId)}/enrollment-codes`, input),
  revokeEnrollmentCode: (s, campId, id) => post(s, `${c(campId)}/enrollment-codes/${e(id)}/revoke`),

  adminHouseholds: (s, campId, q) => get(s, `${c(campId)}/households${qs(q)}`),
  adminHousehold: (s, campId, id) => get(s, `${c(campId)}/households/${e(id)}`),
  householdChildren: (s, campId, id) => get(s, `${c(campId)}/households/${e(id)}/children`),
  addHousehold: (s, campId, houseNumber) => post(s, `${c(campId)}/households`, { houseNumber }),
  setPrimaryContact: (s, campId, id, residentId, version) =>
    patch(s, `${c(campId)}/households/${e(id)}`, { primaryContactId: residentId }, String(version)),
  verifyHousehold: (s, campId, id) => post(s, `${c(campId)}/households/${e(id)}/verify`),
  moveHousehold: (s, campId, id, houseNumber, effectiveOn) =>
    post(s, `${c(campId)}/households/${e(id)}/move`, { houseNumber, effectiveOn }),
  deactivateHousehold: (s, campId, id, reason, effectiveOn) =>
    post(s, `${c(campId)}/households/${e(id)}/deactivate`, { reason, effectiveOn }),
  reactivateHousehold: (s, campId, id) => post(s, `${c(campId)}/households/${e(id)}/reactivate`),
  adminResidents: (s, campId, q) => get(s, `${c(campId)}/residents${qs(q)}`),
  addResident: (s, campId, input) => post(s, `${c(campId)}/residents`, input),
  updateResident: (s, campId, id, input, version) => patch(s, `${c(campId)}/residents/${e(id)}`, input, String(version)),
  verifyResident: (s, campId, id) => post(s, `${c(campId)}/residents/${e(id)}/verify`),
  moveResident: (s, campId, id, householdId, effectiveOn) => post(s, `${c(campId)}/residents/${e(id)}/move`, { householdId, effectiveOn }),
  deactivateResident: (s, campId, id, reason, effectiveOn) =>
    post(s, `${c(campId)}/residents/${e(id)}/deactivate`, { reason, effectiveOn }),
  reactivateResident: (s, campId, id) => post(s, `${c(campId)}/residents/${e(id)}/reactivate`),

  residentImports: (s, campId) => get(s, `${c(campId)}/imports/residents`),
  startResidentImport: (s, campId, input) => post(s, `${c(campId)}/imports/residents`, input),
  residentImport: (s, campId, id) => get(s, `${c(campId)}/imports/residents/${e(id)}`),
  residentImportRows: (s, campId, id, filter, page) => get(s, `${c(campId)}/imports/residents/${e(id)}/rows${qs({ filter, page })}`),
  commitResidentImport: (s, campId, id, input, version) => postIf(s, `${c(campId)}/imports/residents/${e(id)}/commit`, input, version),
  cancelResidentImport: (s, campId, id) => del(s, `${c(campId)}/imports/residents/${e(id)}`),

  corrections: (s, campId, q) => get(s, `${c(campId)}/corrections${qs(q)}`),
  approveCorrection: (s, campId, id, note, version) => postIf(s, `${c(campId)}/corrections/${e(id)}/approve`, { note }, version),
  rejectCorrection: (s, campId, id, reason, version) => postIf(s, `${c(campId)}/corrections/${e(id)}/reject`, { reason }, version),

  branding: (s, campId) => get(s, `${c(campId)}/branding`),
  saveBranding: (s, campId, input, version) => put(s, `${c(campId)}/branding`, input, String(version)),

  adminArticles: (s, campId, q) => get(s, `${c(campId)}/content/articles${qs(q)}`),
  publishArticle: (s, campId, id, input, version) => postIf(s, `${c(campId)}/content/articles/${e(id)}/publish`, input, version),
  unpublishArticle: (s, campId, id, version) => postIf(s, `${c(campId)}/content/articles/${e(id)}/unpublish`, {}, version),
  archiveArticle: (s, campId, id, version) => postIf(s, `${c(campId)}/content/articles/${e(id)}/archive`, {}, version),
  articleRevisions: (s, campId, id) => get(s, `${c(campId)}/content/articles/${e(id)}/revisions`),
  adminArticle: (s, campId, id) => get(s, `/camps/${e(campId)}/admin/guide/articles/${e(id)}`),
  createArticle: (s, campId, input) => post(s, `/camps/${e(campId)}/admin/guide/articles`, input),
  updateArticle: (s, campId, id, input, version) =>
    request(s, "PATCH", `/camps/${e(campId)}/admin/guide/articles/${e(id)}`, input, String(version)).then((r) => r.data as never),
  policyCategories: (s, campId) => get(s, `${c(campId)}/policy-categories`),
  addPolicyCategory: (s, campId, name) => post(s, `${c(campId)}/policy-categories`, { name }),
  renamePolicyCategory: (s, campId, id, name) => patch(s, `${c(campId)}/policy-categories/${e(id)}`, { name }),
  schoolItems: (s, campId, q) => get(s, `${c(campId)}/content/school${qs(q)}`),
  schoolAudiences: (s, campId) => get(s, `${c(campId)}/content/school/audiences`),
  createSchoolItem: (s, campId, input) => post(s, `${c(campId)}/content/school`, input),
  updateSchoolItem: (s, campId, id, input, version) => patch(s, `${c(campId)}/content/school/${e(id)}`, input, String(version)),
  publishSchoolItem: (s, campId, id, version) => postIf(s, `${c(campId)}/content/school/${e(id)}/publish`, {}, version),
  archiveSchoolItem: (s, campId, id, version) => postIf(s, `${c(campId)}/content/school/${e(id)}/archive`, {}, version),

  adminCommittees: (s, campId, q) => get(s, `${c(campId)}/committees${qs(q)}`),
  archiveCommittee: (s, campId, id, reason) => post(s, `${c(campId)}/committees/${e(id)}/archive`, { reason }),
  restoreCommittee: (s, campId, id) => post(s, `${c(campId)}/committees/${e(id)}/restore`),

  permissionMatrix: (s, campId) => get(s, `${c(campId)}/permissions`),
  savePermissionMatrix: (s, campId, grants, version) => put(s, `${c(campId)}/permissions`, { grants }, String(version)),

  staffListings: (s, campId, q) => get(s, `${c(campId)}/staff-listings${qs(q)}`),
  staffListing: (s, campId, id) => get(s, `${c(campId)}/staff-listings/${e(id)}`),
  decideStaffListing: (s, campId, id, decision, input, version) =>
    postIf(s, `${c(campId)}/staff-listings/${e(id)}/${decision}`, input, version),

  exports: (s, campId, q) => get(s, `${c(campId)}/exports${qs(q)}`),
  requestExport: (s, campId, input) => post(s, `${c(campId)}/exports`, input),
  exportDownload: (s, campId, id) => get(s, `${c(campId)}/exports/${e(id)}/download`),

  auditLog: (s, campId, q) => get(s, `${c(campId)}/audit${qs(q)}`),
  auditEntry: (s, campId, id) => get(s, `${c(campId)}/audit/${e(id)}`),
  householdHistory: (s, campId, id) => get(s, `${c(campId)}/audit${qs({ targetType: "household", targetId: id, view: "summary" })}`),

  securitySettings: (s, campId) => get(s, `${c(campId)}/security`),
  saveSecuritySettings: (s, campId, input, version) => put(s, `${c(campId)}/security`, input, String(version)),
  signOutAll: (s, campId, reason) => post(s, `${c(campId)}/security/sign-out-all`, { reason }),
  ssoSettings: (s, campId) => get(s, `${c(campId)}/sso`),
  saveSsoSettings: (s, campId, input, version) => put(s, `${c(campId)}/sso`, input, String(version)),
  testSso: (s, campId) => post(s, `${c(campId)}/sso/test`),

  campSettings: (s, campId) => get(s, `${c(campId)}/settings`),
  saveCampSettings: (s, campId, input, version) => put(s, `${c(campId)}/settings`, input, String(version)),

  consolidatedReport: (s, campId, q) => get(s, `${c(campId)}/reports/consolidated${qs(q)}`),
  exportConsolidated: (s, campId, q) => get(s, `${c(campId)}/reports/consolidated/export${qs(q)}`),
};
