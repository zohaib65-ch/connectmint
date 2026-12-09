"use server";

// Thin callers of the bus service layer. Each validates its input with zod, calls `api` and returns the data or the
// problem. Mutations carry the form's Idempotency-Key; versioned records also carry the version the screen loaded.

import { z } from "zod";
import { api, ApiError } from "@/lib/api";
import type { Problem } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; problem: Problem };

const id = z.string().min(1).max(120);
const key = z.string().min(8).max(80);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^\d{2}:\d{2}$/);
const dir = z.enum(["am", "pm"]);
const wd = z.enum(["mon", "tue", "wed", "thu", "fri"]);
const ver = z.number().int().min(0);
const camp = z.object({ campId: id });
const run$ = z.object({ campId: id, busId: id, date, direction: dir });
const liveType = z.enum(["heading_home", "five_minutes", "delay", "departed", "arrived", "route_change", "cancelled", "emergency"]);

async function run<S extends z.ZodType, T>(schema: S, input: unknown, fn: (d: z.infer<S>, s: Awaited<ReturnType<typeof getSession>>) => Promise<T>): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      problem: {
        status: 422,
        code: "validation_failed",
        title: "Check the highlighted fields",
        errors: parsed.error.issues.map((i) => ({ field: i.path.map(String).join("."), code: i.code, message: i.message })),
      },
    };
  const session = await getSession();
  try {
    return { ok: true, data: await fn(parsed.data, session) };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, problem: error.problem };
    throw error;
  }
}

// ---- Parent (BUS-01) ----
export const loadRidesAction = async (input: unknown) => run(camp.extend({ from: date.optional() }), input, (d, s) => api.busRides(s, d.campId, { from: d.from, days: 10 }));
export const setAttendanceAction = async (input: unknown) =>
  run(
    camp.extend({ rideId: id, key, status: z.enum(["riding", "not_riding"]), reasonCode: z.string().max(60).optional(), note: z.string().max(300).optional(), clientRecordedAt: z.string().max(40) }),
    input,
    (d, s) => api.setAttendance(s, d.campId, d.rideId, { status: d.status, reasonCode: d.reasonCode, note: d.note, clientRecordedAt: d.clientRecordedAt }, d.key),
  );
export const rideHistoryAction = async (input: unknown) => run(camp.extend({ rideId: id }), input, (d, s) => api.rideHistory(s, d.campId, d.rideId));

// ---- Enrollment (BUS-02, BUS-03) ----
const child = z.object({ childId: id, firstName: z.string().max(60), included: z.boolean(), schoolId: z.string().max(60), grade: z.string().max(30), am: z.array(wd), pm: z.array(wd), amStopId: z.string().max(60).optional(), pmStopId: z.string().max(60).optional() });
const draft = z.object({
  children: z.array(child).max(10),
  exceptions: z.array(z.object({ childId: id, date, direction: z.enum(["am", "pm", "both"]), ride: z.enum(["not_riding", "riding"]) })).max(60),
  contacts: z.array(z.object({ name: z.string().min(1, "Enter a name.").max(80), relationship: z.string().min(1, "Enter the relationship.").max(40), phone: z.string().min(6, "Enter a phone number.").max(30) })).max(3),
  duty: z
    .discriminatedUnion("choice", [
      z.object({ choice: z.literal("opt_in"), volunteerIds: z.array(id).min(1, "Pick at least one adult.") }),
      z.object({ choice: z.literal("exemption"), reasonCodeId: id, note: z.string().max(500).optional(), documentUploadIds: z.array(id).max(3) }),
    ])
    .optional(),
});
export const saveDraftAction = async (input: unknown) => run(camp.extend({ draft, ifMatch: z.string().max(10).optional() }), input, (d, s) => api.saveEnrollmentDraft(s, d.campId, d.draft, d.ifMatch));
export const submitEnrollmentAction = async (input: unknown) => run(camp.extend({ draftVersion: ver, key }), input, (d, s) => api.submitEnrollment(s, d.campId, { draftVersion: d.draftVersion, acceptTerms: true }, d.key));
export const declineBusAction = async (input: unknown) =>
  run(camp.extend({ reason: z.enum(["private_transport", "not_needed", "other"]), note: z.string().max(300).optional() }), input, (d, s) => api.declineBus(s, d.campId, { reason: d.reason, note: d.note }));
export const createChangeAction = async (input: unknown) =>
  run(
    camp.extend({
      key,
      type: z.enum(["rides", "stop", "add_child", "remove_child", "bus", "leave"]),
      childId: z.string().max(60).optional(),
      details: z.object({ am: z.array(wd).optional(), pm: z.array(wd).optional(), amStopId: z.string().max(60).optional(), pmStopId: z.string().max(60).optional(), busId: z.string().max(60).optional(), schoolId: z.string().max(60).optional(), grade: z.string().max(30).optional() }),
      effectiveDate: date,
      reason: z.string().min(1, "Add a reason.").max(500),
    }),
    input,
    (d, s) => api.createChangeRequest(s, d.campId, { type: d.type, childId: d.childId || undefined, details: d.details, effectiveDate: d.effectiveDate, reason: d.reason }, d.key),
  );
export const withdrawChangeAction = async (input: unknown) => run(camp.extend({ requestId: id }), input, (d, s) => api.withdrawChangeRequest(s, d.campId, d.requestId));

// ---- Duty (BUS-04, BUS-05) ----
export const loadDutyAction = async (input: unknown) =>
  run(camp.extend({ from: date, to: date, busId: z.string().max(60).optional(), direction: z.string().max(5).optional(), open: z.boolean().optional(), mine: z.boolean().optional() }), input, (d, s) => api.duty(s, d.campId, d));
export const claimShiftAction = async (input: unknown) => run(camp.extend({ shiftId: id, version: ver, key }), input, (d, s) => api.claimShift(s, d.campId, d.shiftId, d.version, d.key));
export const releaseShiftAction = async (input: unknown) => run(camp.extend({ shiftId: id, reason: z.string().max(300).optional(), key }), input, (d, s) => api.releaseShift(s, d.campId, d.shiftId, d.reason || undefined, d.key));
export const swapCandidatesAction = async (input: unknown) => run(camp.extend({ shiftId: id }), input, (d, s) => api.swapCandidates(s, d.campId, d.shiftId));
export const requestSwapAction = async (input: unknown) =>
  run(camp.extend({ shiftId: id, replacementUserId: id, exchangeShiftId: z.string().max(120).optional(), note: z.string().max(300).optional(), key }), input, (d, s) =>
    api.requestSwap(s, d.campId, d.shiftId, { replacementUserId: d.replacementUserId, exchangeShiftId: d.exchangeShiftId || undefined, note: d.note }, d.key),
  );
export const respondSwapAction = async (input: unknown) =>
  run(camp.extend({ swapId: id, action: z.enum(["accept", "decline", "cancel"]), reason: z.string().max(300).optional(), key }), input, (d, s) => api.respondSwap(s, d.campId, d.swapId, d.action, d.reason, d.key));
export const checkInAction = async (input: unknown) => run(camp.extend({ shiftId: id, key }), input, (d, s) => api.checkIn(s, d.campId, d.shiftId, d.key));
export const completeShiftAction = async (input: unknown) => run(camp.extend({ shiftId: id, key }), input, (d, s) => api.completeShift(s, d.campId, d.shiftId, d.key));
export const reportIssueAction = async (input: unknown) =>
  run(camp.extend({ shiftId: id, category: z.string().min(1).max(40), urgency: z.enum(["normal", "urgent"]), description: z.string().min(10, "Describe the issue in a sentence or two.").max(1000) }), input, (d, s) =>
    api.reportIssue(s, d.campId, d.shiftId, { category: d.category, urgency: d.urgency, description: d.description, photoUploadIds: [] }),
  );
export const decideCreditAction = async (input: unknown) =>
  run(camp.extend({ shiftId: id, decision: z.enum(["verify", "decline"]), reason: z.string().max(300).optional(), version: ver }), input, (d, s) => api.decideCredit(s, d.campId, d.shiftId, { decision: d.decision, reason: d.reason }, String(d.version)));
export const assignVolunteerAction = async (input: unknown) =>
  run(camp.extend({ shiftId: id, userId: id, reason: z.string().max(300).optional(), override: z.boolean().optional(), key }), input, (d, s) => api.assignVolunteer(s, d.campId, d.shiftId, { userId: d.userId, reason: d.reason, override: d.override }, d.key));
export const removeAssignmentAction = async (input: unknown) =>
  run(camp.extend({ shiftId: id, assignmentId: id, reason: z.string().min(1, "Give a reason.").max(300), confirm: z.boolean().optional() }), input, (d, s) => api.removeAssignment(s, d.campId, d.shiftId, d.assignmentId, { reason: d.reason, confirm: d.confirm }));

// ---- Manifest (BUS-06) ----
export const loadManifestAction = async (input: unknown) => run(run$, input, (d, s) => api.manifest(s, d.campId, d.busId, d.date, d.direction));
export const setManifestStatusAction = async (input: unknown) =>
  run(
    run$.extend({ entryId: id, key, status: z.enum(["expected", "not_riding", "boarded", "absent", "dropped_off"]), rosterVersion: ver, override: z.boolean().optional(), correction: z.boolean().optional(), reason: z.string().max(300).optional() }),
    input,
    (d, s) => api.setManifestStatus(s, d.campId, d.busId, d.date, d.direction, d.entryId, { status: d.status, rosterVersion: d.rosterVersion, override: d.override, correction: d.correction, reason: d.reason }, d.key),
  );
export const entryHistoryAction = async (input: unknown) => run(run$.extend({ entryId: id }), input, (d, s) => api.manifestEntryHistory(s, d.campId, d.busId, d.date, d.direction, d.entryId));
export const emergencyContactAction = async (input: unknown) => run(run$.extend({ entryId: id }), input, (d, s) => api.emergencyContact(s, d.campId, d.busId, d.date, d.direction, d.entryId));
export const reportDiscrepancyAction = async (input: unknown) =>
  run(run$.extend({ key, type: z.enum(["unlisted_rider", "headcount_mismatch"]), stopId: z.string().max(60).optional(), note: z.string().min(5, "Describe what happened.").max(500), headcount: z.number().int().min(0).max(99).optional() }), input, (d, s) =>
    api.reportDiscrepancy(s, d.campId, d.busId, d.date, d.direction, { type: d.type, stopId: d.stopId, note: d.note, headcount: d.headcount }, d.key),
  );
export const closeManifestAction = async (input: unknown) => run(run$.extend({ rosterVersion: ver }), input, (d, s) => api.closeManifest(s, d.campId, d.busId, d.date, d.direction, d.rosterVersion));
export const resolveDiscrepancyAction = async (input: unknown) => run(camp.extend({ discrepancyId: id, note: z.string().min(1, "Say how it was resolved.").max(500) }), input, (d, s) => api.resolveDiscrepancy(s, d.campId, d.discrepancyId, d.note));

// ---- Live status (BUS-07) ----
export const loadLiveAction = async (input: unknown) => run(camp.extend({ busId: id, date: date.optional(), direction: dir.optional() }), input, (d, s) => api.liveBoard(s, d.campId, d.busId, { date: d.date, direction: d.direction }));
export const postLiveAction = async (input: unknown) =>
  run(
    camp.extend({ busId: id, key, date, direction: dir, type: liveType, message: z.string().min(1, "Write the update.").max(280), delayMinutes: z.number().int().min(1).max(180).optional(), routeChange: z.string().max(200).optional(), templateId: z.string().max(60).optional(), confirmDuplicate: z.boolean().optional() }),
    input,
    (d, s) => api.postLiveStatus(s, d.campId, d.busId, { date: d.date, direction: d.direction, type: d.type, message: d.message, delayMinutes: d.delayMinutes, routeChange: d.routeChange, templateId: d.templateId, confirmDuplicate: d.confirmDuplicate }, d.key),
  );
export const correctLiveAction = async (input: unknown) =>
  run(camp.extend({ busId: id, statusId: id, message: z.string().min(1, "Write the corrected update.").max(280), delayMinutes: z.number().int().min(1).max(180).optional(), version: ver }), input, (d, s) =>
    api.correctLiveStatus(s, d.campId, d.busId, d.statusId, { message: d.message, delayMinutes: d.delayMinutes }, String(d.version)),
  );
export const retractLiveAction = async (input: unknown) => run(camp.extend({ busId: id, statusId: id, reason: z.string().min(1, "Say why.").max(300) }), input, (d, s) => api.retractLiveStatus(s, d.campId, d.busId, d.statusId, d.reason));
export const etaConsentAction = async (input: unknown) => run(camp.extend({ granted: z.boolean() }), input, (d, s) => api.setEtaConsent(s, d.campId, d.granted));
export const saveBusSettingsAction = async (input: unknown) =>
  run(camp.extend({ locationEta: z.boolean(), version: ver }), input, (d, s) => api.saveBusProgramSettings(s, d.campId, { locationEta: d.locationEta }, d.version));
export const etaSharingAction = async (input: unknown) => run(run$.extend({ active: z.boolean() }), input, (d, s) => api.setEtaSharing(s, d.campId, d.busId, { date: d.date, direction: d.direction, active: d.active }));

// ---- Channel (BUS-08) ----
export const loadChannelAction = async (input: unknown) => run(camp.extend({ busId: id }), input, (d, s) => api.busChannel(s, d.campId, d.busId));
export const postChannelAction = async (input: unknown) =>
  run(camp.extend({ busId: id, key, body: z.string().min(1, "Write the announcement.").max(2000), urgent: z.boolean() }), input, (d, s) => api.postChannel(s, d.campId, d.busId, { body: d.body, urgent: d.urgent, attachmentUploadIds: [] }, d.key));
export const deleteChannelPostAction = async (input: unknown) => run(camp.extend({ busId: id, postId: id }), input, (d, s) => api.deleteChannelPost(s, d.campId, d.busId, d.postId));

// ---- Terms (BUS-10) ----
const cutoff = z.object({ dayOffset: z.union([z.literal(-1), z.literal(0)]), time });
export const createTermAction = async (input: unknown) => run(camp.extend({ name: z.string().min(1, "Name the term.").max(80), startDate: date, endDate: date }), input, (d, s) => api.createTerm(s, d.campId, d));
export const updateTermAction = async (input: unknown) =>
  run(
    camp.extend({
      termId: id,
      version: ver,
      term: z.object({
        name: z.string().min(1).max(80),
        startDate: date,
        endDate: date,
        window: z.object({ opensOn: date, closesOn: date, closesAt: time }),
        lateUntil: date.optional(),
        grades: z.array(z.string().max(30)).min(1, "Add at least one grade.").max(20),
        schools: z.array(z.string().max(60)).max(20),
        amCutoff: cutoff,
        pmCutoff: cutoff,
        afterCutoffPolicy: z.enum(["block", "late_notice"]),
        timeZone: z.string().max(60),
      }),
    }),
    input,
    (d, s) => api.updateTerm(s, d.campId, d.termId, d.term, String(d.version)),
  );
export const publishTermAction = async (input: unknown) => run(camp.extend({ termId: id, version: ver, key }), input, (d, s) => api.publishTerm(s, d.campId, d.termId, String(d.version), d.key));
export const closeTermAction = async (input: unknown) => run(camp.extend({ termId: id, version: ver }), input, (d, s) => api.closeTerm(s, d.campId, d.termId, String(d.version)));

// ---- Rules and exemptions (BUS-11) ----
const rules = z.object({
  requiredShifts: z.number().int().min(0).max(40),
  tiers: z.array(z.object({ condition: z.enum(["children_1", "children_2", "children_3plus", "rides_5", "rides_10"]), shifts: z.number().int().min(0).max(40) })).max(5),
  reducedAmount: z.number().int().min(0).max(20),
  additionalAmount: z.number().int().min(0).max(20),
  credits: z.object({ am: z.number().min(0).max(5), pm: z.number().min(0).max(5), other: z.number().min(0).max(5) }),
  minStaffing: z.number().int().min(1).max(6),
  replacementDeadlineHours: z.union([z.literal(12), z.literal(24), z.literal(48), z.literal(72)]),
  reminders: z.array(z.enum(["1h", "24h", "48h"])),
  notRidingReasons: z.array(z.string().min(1).max(40)).min(1).max(10),
  hardshipAllowance: z.number().int().min(0).max(20),
  claimLimitPerWindow: z.number().int().min(1).max(20),
  eligibleVolunteersPerHousehold: z.number().int().min(1).max(4),
  householdParticipation: z.enum(["every_household", "opted_in_only"]),
});
export const previewRulesAction = async (input: unknown) => run(camp.extend({ termId: id, rules }), input, (d, s) => api.previewRules(s, d.campId, d.termId, d.rules));
export const saveRulesAction = async (input: unknown) => run(camp.extend({ termId: id, rules, version: ver }), input, (d, s) => api.saveRules(s, d.campId, d.termId, d.rules, String(d.version)));
const exemption = z.object({ householdId: id, type: z.enum(["full", "reduced", "additional", "hardship", "early_window"]), amount: z.number().int().min(1).max(20).optional(), reasonCodeId: id, expiresOn: date, note: z.string().max(300).optional() });
export const grantExemptionAction = async (input: unknown) => run(camp.extend({ exemption }), input, (d, s) => api.grantExemption(s, d.campId, d.exemption));
export const updateExemptionAction = async (input: unknown) => run(camp.extend({ exemptionId: id, exemption: exemption.partial(), version: ver }), input, (d, s) => api.updateExemption(s, d.campId, d.exemptionId, d.exemption, String(d.version)));
export const revokeExemptionAction = async (input: unknown) => run(camp.extend({ exemptionId: id, reason: z.string().min(1, "Give a reason.").max(300) }), input, (d, s) => api.revokeExemption(s, d.campId, d.exemptionId, d.reason));
export const saveReasonCodeAction = async (input: unknown) =>
  run(camp.extend({ codeId: z.string().max(60).optional(), version: ver.optional(), code: z.object({ name: z.string().min(1).max(60), appliesTo: z.array(z.enum(["exemption", "hardship", "decision"])).min(1), validityDays: z.number().int().min(1).max(730), active: z.boolean() }) }), input, (d, s) =>
    api.saveReasonCode(s, d.campId, d.code, d.codeId, d.version === undefined ? undefined : String(d.version)),
  );

// ---- Routes, vehicles, buses (BUS-12) ----
export const saveRouteAction = async (input: unknown) => run(camp.extend({ routeId: z.string().max(60).optional(), version: ver.optional(), name: z.string().min(1, "Name the route.").max(60), etaEnabled: z.boolean() }), input, (d, s) => api.saveRoute(s, d.campId, { name: d.name, etaEnabled: d.etaEnabled }, d.routeId, d.version === undefined ? undefined : String(d.version)));
export const deleteRouteAction = async (input: unknown) => run(camp.extend({ routeId: id }), input, (d, s) => api.deleteRoute(s, d.campId, d.routeId));
export const saveStopAction = async (input: unknown) =>
  run(camp.extend({ routeId: id, stopId: z.string().max(60).optional(), name: z.string().min(1, "Name the stop.").max(60), amTime: z.string().max(5).optional(), pmTime: z.string().max(5).optional(), landmark: z.string().max(100).optional() }), input, (d, s) =>
    api.saveStop(s, d.campId, d.routeId, { name: d.name, amTime: d.amTime || undefined, pmTime: d.pmTime || undefined, landmark: d.landmark }, d.stopId),
  );
export const deleteStopAction = async (input: unknown) => run(camp.extend({ stopId: id }), input, (d, s) => api.deleteStop(s, d.campId, d.stopId));
export const reorderStopsAction = async (input: unknown) => run(camp.extend({ routeId: id, stopIds: z.array(id).max(40), version: ver }), input, (d, s) => api.reorderStops(s, d.campId, d.routeId, d.stopIds, String(d.version)));
export const saveSupervisionAction = async (input: unknown) => run(camp.extend({ rules: z.array(z.object({ underAge: z.number().int().min(3).max(18), adults: z.number().int().min(1).max(4) })).max(6) }), input, (d, s) => api.saveSupervision(s, d.campId, d.rules));
export const saveVehicleAction = async (input: unknown) =>
  run(camp.extend({ vehicleId: z.string().max(60).optional(), version: ver.optional(), vehicle: z.object({ name: z.string().min(1).max(60), plate: z.string().max(20).optional(), seats: z.number().int().min(4).max(80), accessible: z.boolean(), active: z.boolean() }) }), input, (d, s) =>
    api.saveVehicle(s, d.campId, d.vehicle, d.vehicleId, d.version === undefined ? undefined : String(d.version)),
  );
export const saveTermBusAction = async (input: unknown) =>
  run(camp.extend({ termId: id, busId: z.string().max(60).optional(), version: ver.optional(), name: z.string().min(1, "Name the bus.").max(40), routeId: id, vehicleId: id }), input, (d, s) =>
    api.saveTermBus(s, d.campId, d.termId, { name: d.name, routeId: d.routeId, vehicleId: d.vehicleId }, d.busId, d.version === undefined ? undefined : String(d.version)),
  );
export const generateProposalAction = async (input: unknown) => run(camp.extend({ termId: id }), input, (d, s) => api.generateProposal(s, d.campId, d.termId));
export const moveInProposalAction = async (input: unknown) =>
  run(camp.extend({ termId: id, version: ver, moves: z.array(z.object({ enrollmentChildId: id, busId: id })).min(1).max(50) }), input, (d, s) => api.moveInProposal(s, d.campId, d.termId, d.moves, String(d.version)));
export const confirmProposalAction = async (input: unknown) => run(camp.extend({ termId: id, version: ver, key }), input, (d, s) => api.confirmProposal(s, d.campId, d.termId, String(d.version), d.key));

// ---- Release (BUS-13) ----
const release = z.object({
  mode: z.enum(["fcfs", "all_at_once", "staggered", "assigned", "coordinator"]),
  windows: z.array(z.object({ id: z.string().max(60), opensAt: z.string().max(40), closesAt: z.string().max(40), group: z.enum(["all", "tier_1", "tier_2", "early", "below_quota"]), maxClaims: z.number().int().min(1).max(20).optional(), state: z.enum(["upcoming", "open", "closed"]) })).max(10),
  conflictRules: z.object({ blockOverlap: z.literal(true), blockTwoBuses: z.boolean(), blockBlackouts: z.literal(true), maxPerWeek: z.number().int().min(1).max(10).optional(), minHoursBetween: z.number().int().min(0).max(24) }),
});
export const previewReleaseAction = async (input: unknown) => run(camp.extend({ termId: id, settings: release }), input, (d, s) => api.previewRelease(s, d.campId, d.termId, d.settings));
export const saveReleaseAction = async (input: unknown) => run(camp.extend({ termId: id, settings: release, version: ver }), input, (d, s) => api.saveReleaseSettings(s, d.campId, d.termId, d.settings, String(d.version)));
export const closeWindowAction = async (input: unknown) => run(camp.extend({ termId: id, windowId: id }), input, (d, s) => api.closeReleaseWindow(s, d.campId, d.termId, d.windowId));

// ---- Roster (BUS-14) ----
export const saveTemplateAction = async (input: unknown) =>
  run(camp.extend({ termId: id, templateId: z.string().max(60).optional(), template: z.object({ name: z.string().min(1, "Name the shift.").max(40), direction: z.enum(["am", "pm", "other"]), start: time, end: time, timeZone: z.string().max(60), staffing: z.number().int().min(1).max(6) }) }), input, (d, s) =>
    api.saveShiftTemplate(s, d.campId, d.termId, d.template, d.templateId),
  );
export const deleteTemplateAction = async (input: unknown) => run(camp.extend({ termId: id, templateId: id }), input, (d, s) => api.deleteShiftTemplate(s, d.campId, d.termId, d.templateId));
export const addBlackoutAction = async (input: unknown) => run(camp.extend({ termId: id, date, reason: z.string().min(1, "Give a reason.").max(120), confirm: z.boolean().optional() }), input, (d, s) => api.addBlackout(s, d.campId, d.termId, { date: d.date, reason: d.reason, confirm: d.confirm }));
export const removeBlackoutAction = async (input: unknown) => run(camp.extend({ termId: id, blackoutId: id }), input, (d, s) => api.removeBlackout(s, d.campId, d.termId, d.blackoutId));
export const previewRosterAction = async (input: unknown) =>
  run(
    camp.extend({
      termId: id,
      input: z.object({
        templateIds: z.array(id).min(1, "Pick at least one shift template."),
        weekdays: z.array(wd).min(1, "Pick at least one weekday."),
        range: z.object({ from: date, to: date }),
        skipHolidays: z.boolean(),
        fairRotation: z.boolean(),
        strategy: z.enum(["rotate", "balance_quota"]),
        staffingOverrides: z.array(z.object({ busId: id, staffing: z.number().int().min(1).max(6) })).max(20),
      }),
    }),
    input,
    (d, s) => api.previewRoster(s, d.campId, d.termId, d.input),
  );
export const generateRosterAction = async (input: unknown) => run(camp.extend({ termId: id, previewId: id, key }), input, (d, s) => api.generateRoster(s, d.campId, d.termId, d.previewId, d.key));
export const decideSuggestionAction = async (input: unknown) => run(camp.extend({ termId: id, suggestionId: id, decision: z.enum(["accept", "dismiss"]) }), input, (d, s) => api.decideSuggestion(s, d.campId, d.termId, d.suggestionId, d.decision));

// ---- Approvals (BUS-15) ----
export const loadApprovalAction = async (input: unknown) => run(camp.extend({ approvalId: id }), input, (d, s) => api.approval(s, d.campId, d.approvalId));
export const decideApprovalAction = async (input: unknown) =>
  run(camp.extend({ approvalId: id, decision: z.enum(["approve", "deny"]), reasonCode: z.string().max(60).optional(), note: z.string().max(500).optional(), version: ver, key }), input, (d, s) =>
    api.decideApproval(s, d.campId, d.approvalId, { decision: d.decision, reasonCode: d.reasonCode || undefined, note: d.note }, String(d.version), d.key),
  );

// ---- Notices and templates (BUS-16) ----
const audience = z.object({
  allBuses: z.boolean(),
  busIds: z.array(id).max(20),
  routeIds: z.array(id).max(20),
  stopIds: z.array(id).max(60),
  schools: z.array(z.string().max(60)).max(10),
  grades: z.array(z.string().max(30)).max(20),
  weekdays: z.array(wd),
  directions: z.array(dir),
  date: date.optional(),
  includeVolunteers: z.boolean(),
  volunteersOnly: z.boolean(),
});
export const audiencePreviewAction = async (input: unknown) => run(camp.extend({ audience }), input, (d, s) => api.audiencePreview(s, d.campId, d.audience));
export const sendNoticeAction = async (input: unknown) =>
  run(camp.extend({ key, notice: z.object({ audience, title: z.string().min(1, "Add a title.").max(80), body: z.string().min(1, "Write the notice.").max(2000), urgency: z.enum(["normal", "urgent"]), push: z.boolean(), email: z.boolean(), postToChannels: z.boolean() }) }), input, (d, s) =>
    api.sendNotice(s, d.campId, d.notice, d.key),
  );
export const saveStatusTemplateAction = async (input: unknown) =>
  run(camp.extend({ templateId: z.string().max(60).optional(), type: liveType, message: z.string().min(1, "Write the template.").max(200) }), input, (d, s) => api.saveStatusTemplate(s, d.campId, { type: d.type, message: d.message }, d.templateId));
export const deleteStatusTemplateAction = async (input: unknown) => run(camp.extend({ templateId: id }), input, (d, s) => api.deleteStatusTemplate(s, d.campId, d.templateId));
