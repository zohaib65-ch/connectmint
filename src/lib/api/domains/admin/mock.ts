import "server-only";
import type { AdminApi } from "./contract";
import { adminConsolidatedMock } from "./mock-consolidated";
import { adminContentMock } from "./mock-content";
import { adminOpsMock } from "./mock-ops";
import { adminPeopleMock } from "./mock-people";

export const adminMock: AdminApi = { ...adminPeopleMock, ...adminContentMock, ...adminOpsMock, ...adminConsolidatedMock };
