import "server-only";
import { get, patch, post, put, request } from "../../http/core";
import type { HouseholdsApi } from "./contract";

const h = (id: string) => `/households/${encodeURIComponent(id)}`;
const e = encodeURIComponent;

export const householdsHttp: HouseholdsApi = {
  myHouseholds: (s) => get(s, "/me/households"),
  createHousehold: (s, input) => post(s, "/households", input),
  household: (s, id) => get(s, h(id)),
  householdMembers: (s, id) => get(s, `${h(id)}/members`),
  addHouseholdMember: (s, id, input) => post(s, `${h(id)}/members`, input),
  setHouseholdMemberRole: (s, id, personId, role, version) => patch(s, `${h(id)}/members/${e(personId)}`, { role }, String(version)),
  rolePermissions: (s, id) => get(s, `${h(id)}/roles`),
  setRolePermissions: (s, id, role, permissions) => put(s, `${h(id)}/roles/${e(role)}`, { permissions }),
  properties: (s, id) => get(s, `${h(id)}/properties`),
  addProperty: (s, id, input) => post(s, `${h(id)}/properties`, input),
  householdTasks: (s, id, q) => get(s, `${h(id)}/tasks${q.propertyId ? `?property=${e(q.propertyId)}` : ""}`),
  assignTaskProperty: (s, id, taskId, propertyId, version) => patch(s, `${h(id)}/tasks/${e(taskId)}`, { propertyId }, String(version)),
  householdStaff: (s, id) => get(s, `${h(id)}/staff`),
  householdStaffMember: (s, id, staffId) => get(s, `${h(id)}/staff/${e(staffId)}`),
  inviteHouseholdStaff: (s, id, input) => post(s, `${h(id)}/staff`, input),
  updateHouseholdStaff: (s, id, staffId, body, version) => patch(s, `${h(id)}/staff/${e(staffId)}`, body, String(version)),
  inviteStaffLogin: (s, id, staffId, input) => post(s, `${h(id)}/staff/${e(staffId)}/login-invite`, input),
  addStaffDocument: (s, id, staffId, input) => post(s, `${h(id)}/staff/${e(staffId)}/documents`, input),
  removeStaffDocument: (s, id, staffId, documentId, version) => request(s, "DELETE", `${h(id)}/staff/${e(staffId)}/documents/${e(documentId)}`, undefined, String(version)).then((r) => r.data as never),
  staffMessages: (s, id, staffId) => get(s, `${h(id)}/staff/${e(staffId)}/messages`),
  sendStaffMessage: (s, id, staffId, body) => post(s, `${h(id)}/staff/${e(staffId)}/messages`, { body }),
  householdBilling: (s, id) => get(s, `${h(id)}/billing`),
  householdInvoices: (s, id) => get(s, `${h(id)}/billing/invoices`),
  householdCheckout: (s, id, input) => post(s, `${h(id)}/billing/checkout`, input),
  completeHouseholdCheckout: (s, id, sessionId, outcome) => post(s, `${h(id)}/billing/checkout/complete`, { sessionId, outcome }),
  upgradePreview: (s, id) => get(s, `${h(id)}/upgrade`),
  upgradeHousehold: (s, id, input) => post(s, `${h(id)}/upgrade`, input),
  myStaffWorkplaces: (s) => get(s, "/me/staff-workplaces"),
  staffSelfProfile: (s, id) => get(s, `${h(id)}/me/staff-profile`),
  staffSelfMessages: (s, id) => get(s, `${h(id)}/me/messages`),
  sendStaffSelfMessage: (s, id, body) => post(s, `${h(id)}/me/messages`, { body }),
};
