// MNT-07 Maintenance reports (docs/api-contract.md § Maintenance, GET /maintenance/reports). Aggregates only: no
// resident names or contact details; house requests are grouped as "My house" with no house list.

export type ReportRow = { key: string; label: string; received: number; completed: number; medianHours: number | null; reopened: number };
export type CrewRow = { key: string; label: string; assigned: number; completed: number; medianHours: number | null; overdue: number };

export type MaintenanceReport = {
  from: string;
  to: string;
  totals: { received: number; completed: number; openNow: number; overdueNow: number; medianHours: number | null; reopened: number };
  weeks: { weekStart: string; received: number; completed: number }[];
  byCategory: ReportRow[];
  byLocation: ReportRow[];
  byCrew: CrewRow[];
};
