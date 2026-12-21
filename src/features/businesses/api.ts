import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Business } from "@/lib/api/domains/businesses/types";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

// Server Component loaders for BusinessConnect (M4). Each returns a Result so pages render PermissionDenied (403 role,
// 404 not a member), PlanGate (423 plan_locked), the module-off state (423 module_off) or ErrorState from the problem.

async function result<T>(load: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    if (error instanceof z.ZodError) return { ok: false, problem: { status: 502, code: "contract_mismatch", title: "Unexpected response", detail: error.issues[0]?.message } };
    throw error;
  }
}

const roleSchema = z.enum(["owner", "admin", "manager", "employee", "contractor", "finance", "customer"]);
const businessSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    features: z.array(z.string()),
    modules: z.array(z.string()),
    viewer: z.object({ personId: z.string(), memberId: z.string(), role: roleSchema, permissions: z.array(z.string()), locationIds: z.array(z.string()) }).passthrough(),
    subscription: z.object({ plan: z.enum(["starter", "team", "pro", "enterprise"]), status: z.string(), version: z.number() }).passthrough(),
    locations: z.array(z.object({ id: z.string(), name: z.string(), paused: z.boolean() }).passthrough()),
  })
  .passthrough();

/** The location picked in the shell's location switcher, kept per business in a cookie. null = all of the viewer's locations. */
export const LOCATION_COOKIE = (businessId: string) => `cm_bizloc_${businessId.replace(/[^a-z0-9_]/gi, "")}`;
export async function selectedLocation(b: Pick<Business, "id" | "locations">): Promise<string | null> {
  const v = (await cookies()).get(LOCATION_COOKIE(b.id))?.value;
  return v && b.locations.some((l) => l.id === v) ? v : null;
}

export async function getMyWorkspaces() {
  const s = await getSession();
  return result(() => api.myWorkspaces(s));
}
export async function getMyBusinesses() {
  const s = await getSession();
  return result(() => api.myBusinesses(s));
}
export async function getBusiness(businessId: string) {
  const s = await getSession();
  return result(async () => {
    const b = await api.business(s, businessId);
    businessSchema.parse(b);
    return b;
  });
}
export async function getDashboard(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessDashboard(s, businessId, locationId));
}
export async function getMembers(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessMembers(s, businessId, locationId));
}
export async function getMember(businessId: string, memberId: string) {
  const s = await getSession();
  return result(() => api.businessMember(s, businessId, memberId));
}
export async function getLeave(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessLeave(s, businessId, locationId));
}
export async function getShifts(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessShifts(s, businessId, locationId));
}
export async function getRoles(businessId: string) {
  const s = await getSession();
  return result(() => api.businessRoles(s, businessId));
}
export async function getTasks(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessTasks(s, businessId, locationId));
}
export async function getClients(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessClients(s, businessId, locationId));
}
export async function getBookings(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessBookings(s, businessId, locationId));
}
export async function getInvoices(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessInvoices(s, businessId, locationId));
}
export async function getThreads(businessId: string) {
  const s = await getSession();
  return result(() => api.businessThreads(s, businessId));
}
export async function getThread(businessId: string, threadId: string) {
  const s = await getSession();
  return result(() => api.businessThread(s, businessId, threadId));
}
export async function getSchedule(businessId: string, range: { from: string; to: string }, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessSchedule(s, businessId, range, locationId));
}
export async function getScheduleHistory(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessScheduleHistory(s, businessId, locationId));
}
export async function getClockState(businessId: string) {
  const s = await getSession();
  return result(() => api.businessClockState(s, businessId));
}
export async function getCheckInPoster(businessId: string, locationId: string) {
  const s = await getSession();
  return result(() => api.businessCheckInPoster(s, businessId, locationId));
}
export async function getTimesheets(businessId: string, weekStart: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessTimesheets(s, businessId, weekStart, locationId));
}
export async function getSwaps(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessSwaps(s, businessId, locationId));
}
export async function getProjects(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessProjects(s, businessId, locationId));
}
export async function getRecurring(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessRecurringChecklists(s, businessId, locationId));
}
export async function getBilling(businessId: string) {
  const s = await getSession();
  return result(() => api.businessBilling(s, businessId));
}
export async function getPlanPreview(businessId: string, plan: "starter" | "team" | "pro" | "enterprise") {
  const s = await getSession();
  return result(() => api.previewBusinessPlan(s, businessId, plan));
}

// ---- Batch 3 -----------------------------------------------------------------------------------------------------------

export async function getClientProfile(businessId: string, clientId: string) {
  const s = await getSession();
  return result(() => api.businessClient(s, businessId, clientId));
}
export async function getFollowUps(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessFollowUps(s, businessId, locationId));
}
export async function getInquiries(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessInquiries(s, businessId, locationId));
}
export async function getAppointments(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessAppointments(s, businessId, locationId));
}
export async function getServices(businessId: string) {
  const s = await getSession();
  return result(() => api.businessServices(s, businessId));
}
export async function getResources(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessResources(s, businessId, locationId));
}
export async function getJobs(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessJobs(s, businessId, locationId));
}
export async function getJob(businessId: string, jobId: string) {
  const s = await getSession();
  return result(() => api.businessJob(s, businessId, jobId));
}
export async function getDispatch(businessId: string, date: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessDispatch(s, businessId, date, locationId));
}
export async function getServiceRequests(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessServiceRequests(s, businessId, locationId));
}
export async function getContracts(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessContracts(s, businessId, locationId));
}
export async function getForms(businessId: string) {
  const s = await getSession();
  return result(() => api.businessForms(s, businessId));
}
export async function getQuotes(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessQuotes(s, businessId, locationId));
}
export async function getQuote(businessId: string, quoteId: string) {
  const s = await getSession();
  return result(() => api.businessQuote(s, businessId, quoteId));
}
export async function getInvoice(businessId: string, invoiceId: string) {
  const s = await getSession();
  return result(() => api.businessInvoice(s, businessId, invoiceId));
}
export async function getExpenses(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessExpenses(s, businessId, locationId));
}
export async function getPayRun(businessId: string, weekStart: string) {
  const s = await getSession();
  return result(() => api.businessPayRun(s, businessId, weekStart));
}
export async function getPortal(businessId: string) {
  const s = await getSession();
  return result(() => api.businessPortal(s, businessId));
}

// ---- Batch 4 ----
export async function getInventory(businessId: string, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessInventory(s, businessId, locationId));
}
export async function getCompliance(businessId: string) {
  const s = await getSession();
  return result(() => api.businessCompliance(s, businessId));
}
export async function getAnalytics(businessId: string, range: { from?: string; to?: string }, locationId: string | null) {
  const s = await getSession();
  return result(() => api.businessAnalytics(s, businessId, range, locationId));
}
export async function getAiCenter(businessId: string) {
  const s = await getSession();
  return result(() => api.businessAiCenter(s, businessId));
}
export async function getRecognition(businessId: string) {
  const s = await getSession();
  return result(() => api.businessRecognition(s, businessId));
}
export async function getListing(businessId: string) {
  const s = await getSession();
  return result(() => api.businessListing(s, businessId));
}
/** Public: works signed out. */
export async function getDirectory(query: { q?: string; service?: string; area?: string }) {
  const s = await getSession();
  return result(() => api.businessDirectory(s, query));
}
export async function getDirectoryListing(slug: string) {
  const s = await getSession();
  return result(() => api.businessDirectoryListing(s, slug));
}
