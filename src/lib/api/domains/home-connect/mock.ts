// HomeConnect mock adapter: household dashboard, people, tasks and checklists; meals, attendance, leave, recognition,
// house requests and the assistant; groceries; and the staff workspace, merged into one HomeConnectApi.
import "server-only";
import type { HomeConnectApi } from "./contract";
import { hcFullMock } from "./mock-full";
import { hcGroceriesMock } from "./mock-groceries";
import { hcHomeMock } from "./mock-home";
import { hcHouseholdMock } from "./mock-household";
import { hcStaffMock } from "./mock-staff";

export const homeConnectMock: HomeConnectApi = { ...hcHouseholdMock, ...hcHomeMock, ...hcGroceriesMock, ...hcStaffMock, ...hcFullMock };
export { hcTopicAllowed } from "./mock-shared";
