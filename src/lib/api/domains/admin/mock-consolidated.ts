// ADM-24 mock: the Enterprise consolidated report across every camp the caller administers.

import "server-only";
import type { AdminApi } from "./contract";
import type { ConsolidatedCampRow, ConsolidatedReport } from "./types";
import { problem } from "../../errors";
import { delay } from "../../mock/core";
import { effectiveFeatures } from "../../mock/overrides";
import { consolidatedFigures } from "@/demo-data/consolidated";
import { camps } from "@/demo-data/people";
import { featuresForPlan } from "@/lib/entitlements/plans";
import { adminWho, campById, nowIso, recordAudit } from "./mock-shared";

const hasReport = (campId: string) => {
  const camp = campById(campId);
  return !!camp && effectiveFeatures(campId, featuresForPlan(camp.plan)).includes("reports.consolidated");
};

/** Camps the caller administers on a plan with consolidated reports. */
function reportableCamps(w: ReturnType<typeof adminWho>) {
  return camps.filter((c) => hasReport(c.id) && w.person.memberships.some((m) => m.campId === c.id && m.roles.includes("camp_admin")));
}

function build(s: Parameters<AdminApi["consolidatedReport"]>[0], campId: string, filter?: string): ConsolidatedReport {
  const w = adminWho(s, campId);
  if (!hasReport(campId))
    throw problem(423, "plan_locked", "Not in your plan", "Consolidated reports are part of the Enterprise plan.", {
      current: { feature: "reports.consolidated" },
    });
  const available = reportableCamps(w);
  const wanted = new Set(
    (filter ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean),
  );
  const chosen = wanted.size ? available.filter((c) => wanted.has(c.id)) : available;
  const rows: ConsolidatedCampRow[] = chosen.map((c) => {
    const f = consolidatedFigures[c.id];
    const zero = {
      residents: 0,
      households: 0,
      adults: 0,
      children: 0,
      eventsUpcoming: 0,
      eventsLast90: 0,
      budgetAllocatedMinor: 0,
      budgetCommittedMinor: 0,
      budgetActualMinor: 0,
      maintenanceOpen: 0,
      maintenanceCompleted90: 0,
      busSeats: 0,
      busRiders: 0,
    };
    const v = f ?? { ...zero, months: [] };
    return {
      campId: c.id,
      name: c.name,
      slug: c.slug,
      currency: c.currency,
      residents: v.residents,
      households: v.households,
      adults: v.adults,
      children: v.children,
      eventsUpcoming: v.eventsUpcoming,
      eventsLast90: v.eventsLast90,
      budgetAllocatedMinor: v.budgetAllocatedMinor,
      budgetCommittedMinor: v.budgetCommittedMinor,
      budgetActualMinor: v.budgetActualMinor,
      budgetAvailableMinor: v.budgetAllocatedMinor - v.budgetCommittedMinor - v.budgetActualMinor,
      maintenanceOpen: v.maintenanceOpen,
      maintenanceCompleted90: v.maintenanceCompleted90,
      busSeats: v.busSeats,
      busRiders: v.busRiders,
      busOccupancyPct: v.busSeats ? Math.round((v.busRiders / v.busSeats) * 100) : 0,
    };
  });
  const now = new Date();
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1));
    return d.toISOString().slice(0, 7);
  });
  const series = (pick: "events" | "maintenance") =>
    chosen.map((c) =>
      (consolidatedFigures[c.id]?.months ?? [])
        .map((m) => m[pick])
        .concat(Array(6).fill(0))
        .slice(0, 6),
    );
  const currencies = new Set(rows.map((r) => r.currency));
  return {
    generatedAt: nowIso(),
    available: available.map((c) => ({ campId: c.id, name: c.name })),
    camps: rows,
    totalsCurrency: currencies.size === 1 ? ([...currencies][0] ?? null) : null,
    months,
    eventsByMonth: series("events"),
    maintenanceByMonth: series("maintenance"),
  };
}

const cell = (v: string | number) => (typeof v === "number" ? String(v) : /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const major = (minor: number) => (minor / 100).toFixed(2);

export const adminConsolidatedMock: Pick<AdminApi, "consolidatedReport" | "exportConsolidated"> = {
  async consolidatedReport(s, campId, q) {
    await delay();
    return build(s, campId, q.camps);
  },

  async exportConsolidated(s, campId, q) {
    await delay();
    const r = build(s, campId, q.camps);
    const w = adminWho(s, campId);
    const head = [
      "Camp",
      "Currency",
      "Residents",
      "Households",
      "Adults",
      "Children",
      "Upcoming events",
      "Events (last 90 days)",
      "Budget allocated",
      "Committed",
      "Actual",
      "Available",
      "Maintenance open",
      "Maintenance completed (90 days)",
      "Bus seats",
      "Bus riders",
      "Bus occupancy %",
    ];
    const lines = r.camps.map((c) =>
      [
        c.name,
        c.currency,
        c.residents,
        c.households,
        c.adults,
        c.children,
        c.eventsUpcoming,
        c.eventsLast90,
        major(c.budgetAllocatedMinor),
        major(c.budgetCommittedMinor),
        major(c.budgetActualMinor),
        major(c.budgetAvailableMinor),
        c.maintenanceOpen,
        c.maintenanceCompleted90,
        c.busSeats,
        c.busRiders,
        c.busOccupancyPct,
      ]
        .map(cell)
        .join(","),
    );
    recordAudit(
      campId,
      { name: w.person.name, roleLabel: w.roleLabel },
      {
        category: "settings",
        action: "Exported consolidated report",
        target: { type: "report", id: "consolidated", label: `${r.camps.length} camps`, href: "/admin/consolidated" },
      },
    );
    return { csv: [head.map(cell).join(","), ...lines].join("\n"), fileName: `consolidated-report-${r.generatedAt.slice(0, 10)}.csv` };
  },
};
