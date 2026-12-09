// Facilities domain contract: one method per endpoint in docs/api-contract.md § Facilities.
import type { Session } from "../../contract";
import type {
  Availability,
  Block,
  BlockInput,
  BlockReason,
  Booking,
  BookingDetail,
  BookingInput,
  Equipment,
  EquipmentStatus,
  Facility,
  FacilityAuditEntry,
  FacilityPatch,
  FacilityQuery,
  FacilityStatus,
  FacilitySummary,
  FacilityType,
  ManagedBooking,
  OpeningHours,
} from "./types";

export interface FacilitiesApi {
  // GET /camps/{campId}/facilities
  facilities(session: Session, campId: string, query: FacilityQuery): Promise<{ items: FacilitySummary[]; total: number; canManage: boolean }>;
  // GET /camps/{campId}/facilities/{facilityId} (inactive: 404 for non-managers)
  facility(session: Session, campId: string, facilityId: string): Promise<Facility>;
  // GET /camps/{campId}/facilities/{facilityId}/availability?from&to (max 31 days)
  facilityAvailability(session: Session, campId: string, facilityId: string, from: string, to: string): Promise<Availability>;
  // POST /camps/{campId}/facilities/{facilityId}/bookings (Idempotency-Key required)
  createFacilityBooking(session: Session, campId: string, facilityId: string, input: BookingInput, idempotencyKey: string): Promise<Booking>;
  // GET /camps/{campId}/me/facility-bookings?status
  myFacilityBookings(session: Session, campId: string, status: "upcoming" | "past" | "cancelled"): Promise<{ items: Booking[]; total: number }>;
  // GET /camps/{campId}/facility-bookings/{bookingId}
  facilityBooking(session: Session, campId: string, bookingId: string): Promise<BookingDetail>;
  // POST /camps/{campId}/facility-bookings/{bookingId}/cancel (If-Match, Idempotency-Key)
  cancelFacilityBooking(session: Session, campId: string, bookingId: string, reason: string | undefined, version: number, idempotencyKey: string): Promise<Booking>;
  // GET /camps/{campId}/facility-bookings (facility.manage)
  facilityBookings(
    session: Session,
    campId: string,
    query: { status?: string; facilityId?: string; from?: string; to?: string },
  ): Promise<{ items: ManagedBooking[]; total: number }>;
  // POST /camps/{campId}/facility-bookings/{bookingId}/decision (If-Match, Idempotency-Key)
  decideFacilityBooking(
    session: Session,
    campId: string,
    bookingId: string,
    input: { decision: "approve" | "decline"; reason?: string; note?: string },
    version: number,
    idempotencyKey: string,
  ): Promise<Booking>;
  // POST /camps/{campId}/facilities
  createFacility(session: Session, campId: string, input: { name: string; type: FacilityType; capacity: number }): Promise<Facility>;
  // PATCH /camps/{campId}/facilities/{facilityId} (If-Match)
  updateFacility(session: Session, campId: string, facilityId: string, input: FacilityPatch, version: number): Promise<Facility & { bookingsAffected: number }>;
  // PUT /camps/{campId}/facilities/{facilityId}/hours (If-Match)
  setFacilityHours(
    session: Session,
    campId: string,
    facilityId: string,
    hours: OpeningHours[],
    version: number,
  ): Promise<{ hours: OpeningHours[]; version: number; bookingsOutsideHours: number }>;
  // POST /camps/{campId}/facilities/{facilityId}/status (If-Match, Idempotency-Key)
  setFacilityStatus(
    session: Session,
    campId: string,
    facilityId: string,
    input: { status: FacilityStatus; maintenanceNote?: string; reopensOn?: string },
    version: number,
  ): Promise<Facility & { bookingsInClosure?: number }>;
  // POST /camps/{campId}/facilities/{facilityId}/equipment
  addFacilityEquipment(session: Session, campId: string, facilityId: string, input: Omit<Equipment, "id">): Promise<Equipment>;
  // PATCH /camps/{campId}/facilities/{facilityId}/equipment/{equipmentId}
  updateFacilityEquipment(
    session: Session,
    campId: string,
    facilityId: string,
    equipmentId: string,
    input: Partial<{ name: string; quantity: number; status: EquipmentStatus; note: string }>,
  ): Promise<Equipment>;
  // DELETE /camps/{campId}/facilities/{facilityId}/equipment/{equipmentId}
  deleteFacilityEquipment(session: Session, campId: string, facilityId: string, equipmentId: string): Promise<void>;
  // GET /camps/{campId}/facilities/{facilityId}/activity
  facilityActivity(session: Session, campId: string, facilityId: string): Promise<{ items: FacilityAuditEntry[]; total: number }>;
  // GET /camps/{campId}/facility-blocks
  facilityBlocks(session: Session, campId: string): Promise<{ items: Block[]; total: number }>;
  // POST /camps/{campId}/facility-blocks/preview
  previewFacilityBlock(session: Session, campId: string, input: BlockInput): Promise<{ affectedBookings: ManagedBooking[] }>;
  // POST /camps/{campId}/facility-blocks (Idempotency-Key; 409 bookings_affected with current.affectedBookings)
  createFacilityBlock(
    session: Session,
    campId: string,
    input: BlockInput & { reason: BlockReason; note?: string; cancelAffected: boolean; messageToAffected?: string; previewedBookingIds: string[] },
    idempotencyKey: string,
  ): Promise<Block & { cancelledBookings: number }>;
  // DELETE /camps/{campId}/facility-blocks/{blockId}
  deleteFacilityBlock(session: Session, campId: string, blockId: string): Promise<void>;
}
