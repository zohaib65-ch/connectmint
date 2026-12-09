import "server-only";
import { get } from "../../http/core";
import { enc, qs, send } from "../../http/helpers";
import type { FacilitiesApi } from "./contract";

const c = (campId: string) => `/camps/${campId}`;
const fac = (campId: string, id: string) => `${c(campId)}/facilities/${enc(id)}`;
const bk = (campId: string, id: string) => `${c(campId)}/facility-bookings/${enc(id)}`;

export const facilitiesHttp: FacilitiesApi = {
  facilities: (s, campId, q) => get(s, `${c(campId)}/facilities${qs({ ...q, equipment: q.equipment ? [q.equipment] : undefined })}`),
  facility: (s, campId, id) => get(s, fac(campId, id)),
  facilityAvailability: (s, campId, id, from, to) => get(s, `${fac(campId, id)}/availability${qs({ from, to })}`),
  createFacilityBooking: (s, campId, id, input, key) => send(s, "POST", `${fac(campId, id)}/bookings`, input, { key }),
  myFacilityBookings: (s, campId, status) => get(s, `${c(campId)}/me/facility-bookings${qs({ status })}`),
  facilityBooking: (s, campId, id) => get(s, bk(campId, id)),
  cancelFacilityBooking: (s, campId, id, reason, version, key) => send(s, "POST", `${bk(campId, id)}/cancel`, { reason }, { version, key }),
  facilityBookings: (s, campId, q) => get(s, `${c(campId)}/facility-bookings${qs(q)}`),
  decideFacilityBooking: (s, campId, id, input, version, key) => send(s, "POST", `${bk(campId, id)}/decision`, input, { version, key }),
  createFacility: (s, campId, input) => send(s, "POST", `${c(campId)}/facilities`, input),
  updateFacility: (s, campId, id, input, version) => send(s, "PATCH", fac(campId, id), input, { version }),
  setFacilityHours: (s, campId, id, hours, version) => send(s, "PUT", `${fac(campId, id)}/hours`, { hours }, { version }),
  setFacilityStatus: (s, campId, id, input, version) => send(s, "POST", `${fac(campId, id)}/status`, input, { version }),
  addFacilityEquipment: (s, campId, id, input) => send(s, "POST", `${fac(campId, id)}/equipment`, input),
  updateFacilityEquipment: (s, campId, id, eqId, input) => send(s, "PATCH", `${fac(campId, id)}/equipment/${enc(eqId)}`, input),
  deleteFacilityEquipment: (s, campId, id, eqId) => send(s, "DELETE", `${fac(campId, id)}/equipment/${enc(eqId)}`),
  facilityActivity: (s, campId, id) => get(s, `${fac(campId, id)}/activity`),
  facilityBlocks: (s, campId) => get(s, `${c(campId)}/facility-blocks`),
  previewFacilityBlock: (s, campId, input) => send(s, "POST", `${c(campId)}/facility-blocks/preview`, input),
  createFacilityBlock: (s, campId, input, key) => send(s, "POST", `${c(campId)}/facility-blocks`, input, { key }),
  deleteFacilityBlock: (s, campId, blockId) => send(s, "DELETE", `${c(campId)}/facility-blocks/${enc(blockId)}`),
};
