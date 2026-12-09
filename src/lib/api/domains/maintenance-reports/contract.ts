import type { Session } from "../../contract";
import type { MaintenanceReport } from "./types";

export interface MaintenanceReportsApi {
  // GET /camps/{campId}/maintenance/reports?from&to
  maintenanceReports(session: Session, campId: string, q: { from: string; to: string }): Promise<MaintenanceReport>;
  // GET /camps/{campId}/maintenance/reports/export?from&to (CSV; house numbers only, no names)
  maintenanceReportsExport(session: Session, campId: string, q: { from: string; to: string }): Promise<{ fileName: string; csv: string }>;
}
