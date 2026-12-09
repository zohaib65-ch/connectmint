"use server";

// Facilities Server Actions: zod-validated callers of the service layer. Bookings, cancellations, decisions and
// blocks carry the Idempotency-Key generated when their dialog opened; versioned records carry If-Match.

import { z } from "zod";
import { api } from "@/lib/api";
import { runAction, zCamp, zDate, zId, zKey, zTime, zVer } from "../common/server";

const facilityType = z.enum(["hall", "sports_court", "pool", "meeting_room", "bbq_area", "playground", "other"]);
const reason = z.string().trim().min(5, "Tell the household why, in 5 to 500 characters.").max(500, "Keep it under 500 characters.");
const blockBase = z.object({
  facilityIds: z.array(zId).min(1, "Pick at least one facility."),
  startDate: zDate,
  endDate: zDate,
  allDay: z.boolean(),
  from: zTime.optional(),
  to: zTime.optional(),
});
const rules = z.object({
  requiresApproval: z.boolean(),
  approvalExpiry: z.enum(["24h", "48h", "72h", "2h_before"]),
  minNoticeHours: z.number().int().min(0).max(48),
  maxDaysAhead: z.number().int().min(1).max(365),
  minDurationMinutes: z.number().int().min(15).max(480),
  maxDurationMinutes: z.number().int().min(15).max(480),
  bufferMinutes: z.number().int().min(0).max(60),
  maxActiveBookingsPerHousehold: z.number().int().min(1).max(20),
  cancellationCutoffHours: z.number().int().min(0).max(48),
});

export async function bookFacilityAction(input: unknown) {
  return runAction(
    zCamp.extend({
      facilityId: zId,
      key: zKey,
      date: zDate,
      start: zTime,
      end: zTime,
      guests: z.number().int().min(1, "Enter at least 1 guest.").max(1000),
      purpose: z.string().trim().min(3, "Tell the camp what the booking is for, in up to 280 characters.").max(280, "Tell the camp what the booking is for, in up to 280 characters."),
      acceptRules: z.literal(true, { message: "Agree to the facility rules to book." }),
      equipmentIds: z.array(zId).max(20),
      eventId: zId.optional(),
    }),
    input,
    (d, s) =>
      api.createFacilityBooking(s, d.campId, d.facilityId, { date: d.date, start: d.start, end: d.end, guests: d.guests, purpose: d.purpose, acceptRules: true, equipmentIds: d.equipmentIds, eventId: d.eventId }, d.key),
  );
}

export async function bookingDetailAction(input: unknown) {
  return runAction(zCamp.extend({ bookingId: zId }), input, (d, s) => api.facilityBooking(s, d.campId, d.bookingId));
}

export async function cancelBookingAction(input: unknown) {
  return runAction(zCamp.extend({ bookingId: zId, version: zVer, key: zKey, reason: z.string().trim().max(500).optional() }), input, (d, s) =>
    api.cancelFacilityBooking(s, d.campId, d.bookingId, d.reason || undefined, d.version, d.key),
  );
}

export async function decideBookingAction(input: unknown) {
  return runAction(
    zCamp.extend({ bookingId: zId, version: zVer, key: zKey, decision: z.enum(["approve", "decline"]), reason: reason.optional(), note: z.string().trim().max(500, "Keep the note under 500 characters.").optional() }),
    input,
    (d, s) => api.decideFacilityBooking(s, d.campId, d.bookingId, { decision: d.decision, reason: d.reason, note: d.note || undefined }, d.version, d.key),
  );
}

export async function createFacilityAction(input: unknown) {
  return runAction(
    zCamp.extend({
      name: z.string().trim().min(2, "Enter a name between 2 and 80 characters.").max(80, "Enter a name between 2 and 80 characters."),
      type: facilityType,
      capacity: z.number().int().min(1, "Enter capacity as a whole number of people.").max(1000, "Enter capacity as a whole number of people."),
    }),
    input,
    (d, s) => api.createFacility(s, d.campId, { name: d.name, type: d.type, capacity: d.capacity }),
  );
}

export async function updateFacilityAction(input: unknown) {
  return runAction(
    zCamp.extend({
      facilityId: zId,
      version: zVer,
      patch: z.object({
        name: z.string().trim().min(2).max(80).optional(),
        type: facilityType.optional(),
        description: z.string().max(1000, "Keep the description under 1000 characters.").optional(),
        location: z.string().max(120, "Keep the location under 120 characters.").optional(),
        capacity: z.number().int().min(1).max(1000).optional(),
        maxGuests: z.number().int().min(1).max(1000).optional(),
        rules: rules.optional(),
        rulesText: z.string().trim().max(2000).optional(),
        slotMinutes: z.number().int().refine((n) => [15, 30, 60].includes(n)).optional(),
        photoUploadId: zId.optional(),
      }),
    }),
    input,
    (d, s) => api.updateFacility(s, d.campId, d.facilityId, d.patch, d.version),
  );
}

export async function setHoursAction(input: unknown) {
  return runAction(
    zCamp.extend({
      facilityId: zId,
      version: zVer,
      hours: z.array(z.object({ weekday: z.number().int().min(1).max(7), closed: z.boolean(), opens: zTime.optional(), closes: zTime.optional() })).length(7),
    }),
    input,
    (d, s) => api.setFacilityHours(s, d.campId, d.facilityId, d.hours, d.version),
  );
}

export async function setStatusAction(input: unknown) {
  return runAction(
    zCamp.extend({
      facilityId: zId,
      version: zVer,
      status: z.enum(["active", "limited", "closed_maintenance", "inactive"]),
      maintenanceNote: z.string().trim().max(280).optional(),
      reopensOn: zDate.optional(),
    }),
    input,
    (d, s) => api.setFacilityStatus(s, d.campId, d.facilityId, { status: d.status, maintenanceNote: d.maintenanceNote, reopensOn: d.reopensOn }, d.version),
  );
}

const equipment = z.object({
  name: z.string().trim().min(2, "Enter a name between 2 and 80 characters.").max(80),
  quantity: z.number().int().min(1, "Enter a quantity from 1 to 999.").max(999, "Enter a quantity from 1 to 999."),
  status: z.enum(["available", "in_repair", "out_of_service"]),
  note: z.string().trim().max(280).optional(),
});

export async function saveEquipmentAction(input: unknown) {
  return runAction(zCamp.extend({ facilityId: zId, equipmentId: zId.optional(), equipment }), input, (d, s) =>
    d.equipmentId ? api.updateFacilityEquipment(s, d.campId, d.facilityId, d.equipmentId, d.equipment) : api.addFacilityEquipment(s, d.campId, d.facilityId, d.equipment),
  );
}

export async function deleteEquipmentAction(input: unknown) {
  return runAction(zCamp.extend({ facilityId: zId, equipmentId: zId }), input, (d, s) => api.deleteFacilityEquipment(s, d.campId, d.facilityId, d.equipmentId));
}

export async function previewBlockAction(input: unknown) {
  return runAction(zCamp.merge(blockBase), input, (d, s) => api.previewFacilityBlock(s, d.campId, { facilityIds: d.facilityIds, startDate: d.startDate, endDate: d.endDate, allDay: d.allDay, from: d.from, to: d.to }));
}

export async function createBlockAction(input: unknown) {
  return runAction(
    zCamp.merge(blockBase).extend({
      key: zKey,
      reason: z.enum(["maintenance", "camp_event", "cleaning", "weather", "other"]),
      note: z.string().trim().max(280, "Describe the reason in up to 280 characters.").optional(),
      messageToAffected: z.string().trim().max(500, "Keep the message under 500 characters.").optional(),
      cancelAffected: z.boolean(),
      previewedBookingIds: z.array(zId),
    }),
    input,
    (d, s) => {
      const { campId, key, ...rest } = d;
      return api.createFacilityBlock(s, campId, rest, key);
    },
  );
}

export async function deleteBlockAction(input: unknown) {
  return runAction(zCamp.extend({ blockId: zId }), input, (d, s) => api.deleteFacilityBlock(s, d.campId, d.blockId));
}
