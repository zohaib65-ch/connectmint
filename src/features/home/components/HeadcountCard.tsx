"use client";

import { useState } from "react";
import { StatGroup } from "@/components/shared/data/StatGroup";
import type { Headcount } from "@/lib/api/types";
import { formatFromNow } from "@/lib/format/date";
import { useRealtime } from "@/lib/realtime/RealtimeProvider";

/** Live aggregates (rule 8). camp:headcount replaces the numbers; older versions are dropped; no announcement. */
export function HeadcountCard({ initial, base, isAdmin }: { initial: Headcount; base: string; isAdmin: boolean }) {
  const [state, setState] = useState({ headcount: initial, version: 0 });
  useRealtime("camp:headcount", (event) => {
    setState((current) => (event.version > current.version ? { headcount: event.data as Headcount, version: event.version } : current));
  });
  const h = state.headcount;
  // Rule 8: admins go to ADM-04 for every number; others reach DIR-01 and DIR-02, and adults and children aren't links.
  const admin = `${base}/admin`;
  return (
    <section aria-labelledby="headcount-title" className="space-y-3">
      <h2 id="headcount-title" className="text-base">
        Camp now
      </h2>
      <StatGroup
        label="Camp now"
        stats={[
          { label: "Active residents", value: h.activeResidents, href: isAdmin ? admin : `${base}/directory` },
          { label: "Households", value: h.households, href: isAdmin ? admin : `${base}/directory?tab=households` },
          ...(isAdmin
            ? [
                { label: "Adults", value: h.adults, href: admin },
                { label: "Children", value: h.children, href: admin },
              ]
            : []),
        ]}
      />
      {isAdmin ? null : (
        <dl className="grid grid-cols-2 gap-3">
          <div className="rounded-card border bg-card p-3 shadow-card">
            <dt className="text-[13px] text-muted-foreground">Adults</dt>
            <dd className="font-heading text-2xl font-semibold tabular">{h.adults}</dd>
          </div>
          <div className="rounded-card border bg-card p-3 shadow-card">
            <dt className="text-[13px] text-muted-foreground">Children</dt>
            <dd className="font-heading text-2xl font-semibold tabular">{h.children}</dd>
          </div>
        </dl>
      )}
      <p className="text-[13px] text-muted-foreground">Updated {formatFromNow(h.updatedAt).toLowerCase()}</p>
    </section>
  );
}
