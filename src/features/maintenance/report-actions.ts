"use server";

import { api } from "@/lib/api";
import { runAction, zCamp, zDate } from "../common/server";

/** MNT-07 Export CSV. */
export async function exportMaintenanceReportAction(input: unknown) {
  return runAction(zCamp.extend({ from: zDate, to: zDate }), input, (d, s) => api.maintenanceReportsExport(s, d.campId, { from: d.from, to: d.to }));
}
