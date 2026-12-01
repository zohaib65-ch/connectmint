// Calendar and Explore feeds (docs/api-contract.md: GET …/calendar, GET …/explore).

import type { NavIconName } from "@/components/layout/nav";
import type { StatusKey } from "@/components/shared/display/status";
import type { FeatureKey, PlanKey } from "@/lib/entitlements/plans";

export const calendarKinds = ["event", "rsvp", "meeting", "school", "bus_shift", "booking", "household_task"] as const;
export type CalendarKind = (typeof calendarKinds)[number];

export type CalendarFeedItem = {
  id: string;
  kind: CalendarKind;
  title: string;
  /** Timed items: ISO instants. */
  startAt?: string;
  endAt?: string;
  allDay: boolean;
  /** All-day items: local dates. */
  date?: string;
  endDate?: string;
  href: string;
  status?: StatusKey;
  location?: string;
  committee?: { id: string; name: string };
  /** School holidays are all-day school items flagged as holidays. */
  holiday?: boolean;
  mine: boolean;
};

export type CalendarQuery = { from: string; to: string; kinds?: CalendarKind[]; committeeId?: string; mine?: boolean };

export type CalendarFeed = { timeZone: string; items: CalendarFeedItem[] };

export type ExploreTool = {
  key: string;
  label: string;
  description: string;
  icon: NavIconName;
  href: string;
  count?: { value: number; label: string };
  locked?: { feature: FeatureKey; plan: PlanKey };
};

export type ExploreSection = { key: string; title: string; scopeLabel?: string; tools: ExploreTool[] };

export type ExploreFeed = { sections: ExploreSection[]; generatedAt: string };
