import "server-only";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for standalone HomeConnect (M3). Each returns a Result so pages render PermissionDenied
// (403 role, 404 not a member), PlanGate (423) or ErrorState from the problem. Core responses are zod-checked: a
// mismatch is a contract error and renders the server error state.

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    if (error instanceof z.ZodError) return { ok: false, problem: { status: 502, code: "contract_mismatch", title: "Unexpected response", detail: error.issues[0]?.message } };
    throw error;
  }
}

const roleSchema = z.enum(["owner", "manager", "adult", "teen", "viewer"]);
const householdSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    origin: z.enum(["standalone", "camp_lite"]),
    features: z.array(z.string()),
    viewer: z.object({ personId: z.string(), name: z.string(), role: roleSchema, permissions: z.array(z.string()) }),
    subscription: z.object({ plan: z.enum(["lite", "home", "family", "estate"]), status: z.string(), version: z.number() }).passthrough(),
    counts: z.object({ members: z.number(), staff: z.number(), activeStaff: z.number(), properties: z.number(), tasks: z.number() }),
  })
  .passthrough();
const listSchema = z.array(z.object({ id: z.string(), name: z.string(), role: roleSchema, plan: z.string(), status: z.string() }).passthrough());

export async function getMyHouseholds() {
  const s = await getSession();
  return result(async () => {
    const items = await api.myHouseholds(s);
    listSchema.parse(items);
    return items;
  });
}

export async function getHousehold(householdId: string) {
  const s = await getSession();
  return result(async () => {
    const h = await api.household(s, householdId);
    householdSchema.parse(h);
    return h;
  });
}

export async function getHouseholdMembers(householdId: string) {
  const s = await getSession();
  return result(() => api.householdMembers(s, householdId));
}

export async function getRolePermissions(householdId: string) {
  const s = await getSession();
  return result(() => api.rolePermissions(s, householdId));
}

export async function getProperties(householdId: string) {
  const s = await getSession();
  return result(() => api.properties(s, householdId));
}

export async function getHouseholdTasks(householdId: string, propertyId?: string) {
  const s = await getSession();
  return result(() => api.householdTasks(s, householdId, { propertyId }));
}

export async function getHouseholdStaff(householdId: string) {
  const s = await getSession();
  return result(() => api.householdStaff(s, householdId));
}

/**
 * The staff profile. `withPay`: the viewer may see payroll on a plan with it; pay then comes from the Payroll salary
 * record (the one source of truth), so the profile and Payroll can never disagree. null = no salary set yet.
 */
export async function getStaffProfile(householdId: string, staffId: string, withMessages: boolean, withPay = false) {
  const s = await getSession();
  return result(async () => {
    const [staff, messages, payroll] = await Promise.all([
      api.householdStaffMember(s, householdId, staffId),
      withMessages ? api.staffMessages(s, householdId, staffId) : Promise.resolve(null),
      withPay ? api.payrollOverview(s, householdId).catch(() => null) : Promise.resolve(null),
    ]);
    const salary = payroll ? (payroll.salaries.find((x) => x.staff.id === staffId) ?? null) : undefined;
    return { staff, messages, salary };
  });
}

export async function getHouseholdBilling(householdId: string) {
  const s = await getSession();
  return result(() => api.householdBilling(s, householdId));
}

export async function getUpgradePreview(householdId: string) {
  const s = await getSession();
  return result(() => api.upgradePreview(s, householdId));
}

// ---- Household operations (M3 Batch 3) ----------------------------------------------------------------------------

export async function getPayroll(householdId: string, periodId?: string) {
  const s = await getSession();
  return result(async () => {
    const overview = await api.payrollOverview(s, householdId);
    const pick = periodId && overview.periods.some((p) => p.id === periodId) ? periodId : (overview.periods.find((p) => p.status !== "paid") ?? overview.periods[0])?.id;
    const period = pick ? await api.payPeriod(s, householdId, pick) : null;
    return { overview, period };
  });
}

export async function getHouseholdBudgets(householdId: string, month: string) {
  const s = await getSession();
  return result(() => api.householdBudgets(s, householdId, month));
}

export async function getSpending(householdId: string, range: { from: string; to: string }) {
  const s = await getSession();
  return result(() => api.spendingReport(s, householdId, range));
}

export async function getMaintenance(householdId: string) {
  const s = await getSession();
  return result(() => api.maintenanceOverview(s, householdId));
}

export async function getRewards(householdId: string) {
  const s = await getSession();
  return result(() => api.rewardsOverview(s, householdId));
}

export async function getAssistant(householdId: string) {
  const s = await getSession();
  return result(() => api.householdAssistant(s, householdId));
}

/** Monthly total from the Payroll salary records (overview card). null when the viewer can't see payroll. */
export async function getMonthlyPayroll(householdId: string) {
  const s = await getSession();
  return result(async () => {
    const o = await api.payrollOverview(s, householdId);
    const monthly = o.salaries.filter((x) => x.basis === "salary" && x.period === "monthly");
    return { amountMinor: monthly.reduce((sum, x) => sum + x.rate.amountMinor, 0), counted: monthly.length, total: o.salaries.length };
  });
}

// ---- Staff hiring (Batch 4) ---------------------------------------------------------------------------------------

export async function getHiringDirectory(householdId: string, q: import("@/lib/api/domains/staff-hiring/types").DirectoryQuery) {
  const s = await getSession();
  return result(() => api.hiringDirectory(s, householdId, q));
}
export async function getHiringListing(householdId: string, listingId: string) {
  const s = await getSession();
  return result(() => api.hiringListing(s, householdId, listingId));
}
export async function getHiringApplications(householdId: string) {
  const s = await getSession();
  return result(() => api.hiringApplications(s, householdId));
}
export async function getHiringApplication(householdId: string, applicationId: string) {
  const s = await getSession();
  return result(() => api.hiringApplication(s, householdId, applicationId));
}

// ---- CampConnect integration (Batch 4) ----------------------------------------------------------------------------

export async function getCampLink(householdId: string) {
  const s = await getSession();
  return result(() => api.campLink(s, householdId));
}
export async function getCampCoordination(householdId: string, from: string) {
  const s = await getSession();
  return result(() => api.campCoordination(s, householdId, from));
}

// ---- Staff workspace (Batch 4) -----------------------------------------------------------------------------------

export async function getStaffWorkplaces() {
  const s = await getSession();
  return result(() => api.myStaffWorkplaces(s));
}
export async function getStaffSelfProfile(householdId: string) {
  const s = await getSession();
  return result(() => api.staffSelfProfile(s, householdId));
}
export async function getStaffSelfMessages(householdId: string) {
  const s = await getSession();
  return result(() => api.staffSelfMessages(s, householdId));
}
