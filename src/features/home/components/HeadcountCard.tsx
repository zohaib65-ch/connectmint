"use client";

import { useState } from "react";
import Link from "next/link";
import { BabyIcon, ChevronRightIcon, HouseIcon, UserRoundIcon, UsersRoundIcon } from "lucide-react";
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
  const residents = isAdmin ? admin : `${base}/directory`;
  const tiles = [
    {
      label: "Active residents",
      value: h.activeResidents,
      icon: UsersRoundIcon,
      href: residents,
      tone: "bg-accent text-accent-foreground",
    },
    {
      label: "Households",
      value: h.households,
      icon: HouseIcon,
      href: isAdmin ? admin : `${base}/directory?tab=households`,
      tone: "bg-highlight-soft text-foreground",
    },
    { label: "Adults", value: h.adults, icon: UserRoundIcon, href: isAdmin ? admin : undefined, tone: "bg-info-soft text-info" },
    { label: "Children", value: h.children, icon: BabyIcon, href: isAdmin ? admin : undefined, tone: "bg-success-soft text-success" },
  ];
  return (
    <section aria-labelledby="headcount-title" className="flex flex-col gap-3">
      <div className="flex min-h-11 items-center">
        <h2 id="headcount-title" className="text-lg font-semibold text-primary">
          Camp now
        </h2>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(({ label, value, icon: Icon, href, tone }) => {
          const body = (
            <>
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${tone}`}>
                <Icon aria-hidden className="size-5" />
              </span>
              <span className="flex min-w-0 flex-col">
                <dt className="truncate text-[13px] text-muted-foreground">{label}</dt>
                <dd className="font-heading text-2xl leading-tight font-semibold tabular">{value}</dd>
              </span>
              {href ? <ChevronRightIcon aria-hidden className="ms-auto size-4 shrink-0 text-muted-foreground" /> : null}
            </>
          );
          const cls = "flex h-full items-center gap-3 rounded-card border bg-card p-4 shadow-card";
          return (
            <div key={label}>
              {href ? (
                <Link href={href} className={`${cls} transition-colors hover:border-primary/40`}>
                  {body}
                </Link>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </div>
          );
        })}
      </dl>
      <p className="text-[13px] text-muted-foreground">Updated {formatFromNow(h.updatedAt).toLowerCase()}</p>
    </section>
  );
}
