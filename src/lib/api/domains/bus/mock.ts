// Bus duty mock adapter: the parent, duty, run-day and coordinator handlers merged into one BusApi.
import "server-only";
import type { BusApi } from "./contract";
import { busCoordMock } from "./mock-coord";
import { busDutyMock } from "./mock-duty";
import { busParentMock } from "./mock-parent";
import { busRosterMock } from "./mock-roster";
import { busRunMock } from "./mock-run";

export const busMock: BusApi = { ...busParentMock, ...busDutyMock, ...busRunMock, ...busCoordMock, ...busRosterMock };
export { busTopicAllowed } from "./mock-parent";
