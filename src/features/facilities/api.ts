import "server-only";
import { api } from "@/lib/api";
import type { FacilityQuery } from "@/lib/api/domains/facilities/types";
import { load } from "../common/server";
import { addDays } from "./labels";

// Server Component loaders for FAC-01…05. Each returns a Result for PermissionDenied / PlanGate / ErrorState.

export const getFacilities = (campId: string, q: FacilityQuery) => load((s) => api.facilities(s, campId, q));

/** FAC-02: the facility and the week's availability (Monday to Sunday). */
export const getFacilityWeek = (campId: string, facilityId: string, monday: string) =>
  load(async (s) => {
    const [facility, availability] = await Promise.all([api.facility(s, campId, facilityId), api.facilityAvailability(s, campId, facilityId, monday, addDays(monday, 6))]);
    return { facility, availability };
  });

export const getMyBookings = (campId: string, status: "upcoming" | "past" | "cancelled") => load((s) => api.myFacilityBookings(s, campId, status));

/** FAC-04: the tab's data plus the approval count for the tab badge. */
export const getManage = (campId: string, tab: "approvals" | "bookings" | "facilities" | "blocks", q: { status?: string; facilityId?: string; from?: string; to?: string }) =>
  load(async (s) => {
    const [approvals, facilities] = await Promise.all([api.facilityBookings(s, campId, { status: "pending_approval" }), api.facilities(s, campId, { includeInactive: true })]);
    const bookings = tab === "bookings" ? await api.facilityBookings(s, campId, q) : null;
    const blocks = tab === "blocks" ? await api.facilityBlocks(s, campId) : null;
    return { approvals: approvals.items, facilities: facilities.items, bookings: bookings?.items ?? [], blocks: blocks?.items ?? [] };
  });

/** FAC-04 facility settings view: the facility and its activity (activity needs facility.manage, so others get the 403 state). */
export const getFacilitySettings = (campId: string, facilityId: string) =>
  load(async (s) => {
    const [facility, activity] = await Promise.all([api.facility(s, campId, facilityId), api.facilityActivity(s, campId, facilityId)]);
    return { facility, activity: activity.items };
  });
