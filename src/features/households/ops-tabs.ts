// Tab bars shared by the maintenance and rewards pages and their sub-routes (repair requests, recognition).

export function maintenanceTabs(base: string) {
  const m = `${base}/maintenance`;
  return [
    { id: "schedules", label: "Schedules", href: m },
    { id: "history", label: "History", href: `${m}?tab=history` },
    { id: "vendors", label: "Vendors", href: `${m}?tab=vendors` },
    { id: "requests", label: "Repair requests", href: `${m}/requests` },
  ];
}

export function rewardsTabs(base: string, pending?: number) {
  const r = `${base}/rewards`;
  return [
    { id: "overview", label: "Overview", href: r },
    { id: "bonuses", label: "Bonuses", href: `${r}?tab=bonuses`, count: pending || undefined },
    { id: "rules", label: "Reward rules", href: `${r}?tab=rules` },
    { id: "recognition", label: "Recognition", href: `${r}/recognition` },
  ];
}

export function hiringTabs(base: string, open?: number) {
  const h = `${base}/hiring`;
  return [
    { id: "directory", label: "Staff directory", href: h },
    { id: "applications", label: "Hiring", href: `${h}/applications`, count: open || undefined },
  ];
}

/** Staff workspace navigation (Today, Schedule, Messages, Requests, Profile). `q` keeps the chosen household. */
export function workTabs(q: string) {
  return [
    { id: "today", label: "Today", href: `/homeconnect/work${q}` },
    { id: "schedule", label: "Schedule", href: `/homeconnect/work/schedule${q}` },
    { id: "messages", label: "Messages", href: `/homeconnect/work/messages${q}` },
    { id: "requests", label: "Requests", href: `/homeconnect/work/requests${q}` },
    { id: "profile", label: "Profile", href: `/homeconnect/work/profile${q}` },
  ];
}
