import "server-only";
import { api } from "@/lib/api";
import { load } from "../common/server";

/** MNT-07 loader. */
export const getMaintenanceReport = (campId: string, from: string, to: string) => load((s) => api.maintenanceReports(s, campId, { from, to }));
