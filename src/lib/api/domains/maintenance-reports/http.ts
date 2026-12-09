import "server-only";
import { get } from "../../http/core";
import { qs } from "../../http/helpers";
import type { MaintenanceReportsApi } from "./contract";

export const maintenanceReportsHttp: MaintenanceReportsApi = {
  maintenanceReports: (s, campId, q) => get(s, `/camps/${campId}/maintenance/reports${qs(q)}`),
  maintenanceReportsExport: (s, campId, q) => get(s, `/camps/${campId}/maintenance/reports/export${qs(q)}`),
};
