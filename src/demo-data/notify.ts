// Shared notifications demo data (M4 Batch 6). One module for all three apps: categories, seeded inbox items,
// templates (with lock-screen text) and the device list. Items are seeded per suite and generated per tenant, so a
// person sees only the tenant they are looking at. Bus alerts go only to the families and personnel on that ride.

import type { NotifyChannel, NotifySuite } from "@/lib/api/domains/notify/types";

export type NotifyCategorySeed = { key: string; label: string; description: string; locked?: boolean; sensitive?: boolean; defaults: [inApp: boolean, push: boolean, email: boolean] };

export const NOTIFY_CATEGORIES: Record<NotifySuite, NotifyCategorySeed[]> = {
  campconnect: [
    { key: "safety", label: "Safety alerts", description: "Emergencies and camp-wide safety notices", locked: true, defaults: [true, true, true] },
    { key: "bus", label: "Bus duty", description: "Delays, stop changes and duty reminders for your ride", sensitive: true, defaults: [true, true, false] },
    { key: "events", label: "Events", description: "New events, reminders and waitlist changes", defaults: [true, true, false] },
    { key: "marketplace", label: "Marketplace", description: "Quotes, bookings and invoices from providers", defaults: [true, false, true] },
    { key: "finance", label: "Finance", description: "Spending requests and approvals", defaults: [true, false, true] },
  ],
  homeconnect: [
    { key: "staff", label: "Staff", description: "Check-ins, leave and payroll reminders", defaults: [true, true, false] },
    { key: "services", label: "Services", description: "Quotes, visits and invoices from service providers", defaults: [true, true, true] },
    { key: "children", label: "Children", description: "Pick-ups, school and activity reminders", sensitive: true, defaults: [true, true, false] },
    { key: "home", label: "Home", description: "Maintenance, tasks and groceries", defaults: [true, false, false] },
  ],
  businessconnect: [
    { key: "jobs", label: "Jobs and bookings", description: "New requests, assignments and changes", defaults: [true, true, false] },
    { key: "schedule", label: "Schedule", description: "Shift changes, swaps and leave", defaults: [true, true, false] },
    { key: "money", label: "Money", description: "Invoices, payments and expenses", defaults: [true, false, true] },
    { key: "compliance", label: "Compliance", description: "Expiring certificates and documents", defaults: [true, false, true] },
    { key: "marketplace", label: "Marketplace", description: "Camp and household requests and grants", defaults: [true, true, true] },
  ],
};

/** Who is on the Bus 2 morning ride (families with riders, volunteers, personnel and the coordinator). */
export const BUS_RIDE_AUDIENCE = { label: "Bus 2 morning ride", personIds: ["u_noor", "u_karim", "u_grace", "u_joseph", "u_lucas", "u_sana"] };

/** Seeded inbox: [id, category, title, body, hours ago, urgent, link (relative to the suite base), only for these people?]. */
export type NotifyItemSeed = [id: string, category: string, title: string, body: string, hoursAgo: number, urgent: boolean, link: string, onlyFor?: string[]];

export const NOTIFY_ITEMS: Record<NotifySuite, NotifyItemSeed[]> = {
  campconnect: [
    ["n_c_bus", "bus", "Bus 2 is running 10 minutes late", "The morning ride left Gate 2 at 07:35. Pick-up times on your stop move by 10 minutes.", 1, true, "/bus", BUS_RIDE_AUDIENCE.personIds],
    ["n_c_evt", "events", "Family movie night: 6 places left", "Saturday 19:00 at the clubhouse. Register before Thursday.", 5, false, "/events"],
    ["n_c_mkt", "marketplace", "Harbor & Pine sent a quote", "CR-2101 Spring fair catering: AED 1,800. Review and approve.", 20, false, "/marketplace?tab=requests"],
    ["n_c_fin", "finance", "Spending request approved", "SR-104 for the summer fair decorations was approved.", 30, false, "/finance"],
    ["n_c_safe", "safety", "Water off in Block C, 10:00 to 12:00", "Planned maintenance. Store water before 10:00.", 50, false, "/home"],
  ],
  homeconnect: [
    ["n_h_svc", "services", "Lina checked in for the weekly clean", "Harbor & Pine shared an update on CR-2095.", 2, false, "/services?tab=requests"],
    ["n_h_staff", "staff", "Payroll is ready to review", "This month's payroll for 2 staff members is ready.", 8, false, "/payroll"],
    ["n_h_kids", "children", "Pick-up reminder at 15:10", "Today's pick-up is at the school gate.", 3, true, "/calendar"],
    ["n_h_home", "home", "Boiler service is due", "Book the annual boiler service before the end of the month.", 40, false, "/maintenance"],
  ],
  businessconnect: [
    ["n_b_mkt", "marketplace", "New request from Stephanie camp", "CR-2101 Spring fair catering is waiting for your quote.", 1, true, "/marketplace"],
    ["n_b_job", "jobs", "Job reassigned to you", "Weekly clean at the Downtown office, tomorrow 09:00.", 6, false, "/bookings/jobs"],
    ["n_b_sch", "schedule", "Shift swap approved", "Your Thursday shift moved to Friday 08:00 to 16:00.", 18, false, "/schedule"],
    ["n_b_money", "money", "Invoice INV-1042 was paid", "Grant Dental Group paid AED 2,400.", 26, false, "/finance/invoices"],
    ["n_b_comp", "compliance", "A certificate expires in 14 days", "First aid certificate for one team member.", 70, false, "/compliance"],
  ],
};

/** Templates: [id, key, category, channels, title, body, lock-screen text, audience]. */
export type NotifyTemplateSeed = [id: string, key: string, category: string, channels: NotifyChannel[], title: string, body: string, lockScreen: string, audience: string];

export const NOTIFY_TEMPLATES: Record<NotifySuite, NotifyTemplateSeed[]> = {
  campconnect: [
    ["tp_c_bus_delay", "bus.delay", "bus", ["inApp", "push"], "{bus} is running {minutes} minutes late", "The {ride} left {stop} at {time}.", "Bus update from {camp}", "Families and personnel on that ride only"],
    ["tp_c_bus_noshow", "bus.no_show", "bus", ["inApp", "push"], "{child} wasn't at the stop", "{child} wasn't at {stop} for the {ride}.", "Bus update from {camp}", "That child's guardians only"],
    ["tp_c_event", "event.reminder", "events", ["inApp", "push", "email"], "{event} starts {when}", "{place}. {spaces} places left.", "{event} starts {when}", "Registered members"],
    ["tp_c_quote", "marketplace.quote", "marketplace", ["inApp", "email"], "{provider} sent a quote", "{number} {title}: {amount}.", "New quote in CampConnect", "The requester and coordinators"],
    ["tp_c_safety", "safety.notice", "safety", ["inApp", "push", "email"], "{title}", "{body}", "{title}", "Everyone in the camp"],
  ],
  homeconnect: [
    ["tp_h_checkin", "staff.checkin", "staff", ["inApp", "push"], "{staff} checked in", "{staff} checked in at {time}.", "Update from {household}", "Household managers"],
    ["tp_h_pickup", "children.pickup", "children", ["inApp", "push"], "Pick-up reminder at {time}", "Today's pick-up for {child} is at {place}.", "Reminder from {household}", "Adults in the household"],
    ["tp_h_service", "services.update", "services", ["inApp", "push", "email"], "{provider} shared an update", "{number}: {text}", "Service update", "The requester"],
  ],
  businessconnect: [
    ["tp_b_request", "marketplace.request", "marketplace", ["inApp", "push", "email"], "New request from {client}", "{number} {title} is waiting for your quote.", "New request in BusinessConnect", "Owners, admins and managers with bookings"],
    ["tp_b_assign", "jobs.assigned", "jobs", ["inApp", "push"], "Job assigned to you", "{job} at {place}, {when}.", "You have a new job", "The assigned team member"],
    ["tp_b_paid", "money.paid", "money", ["inApp", "email"], "Invoice {number} was paid", "{client} paid {amount}.", "Payment received", "Owners and finance"],
    ["tp_b_cert", "compliance.expiring", "compliance", ["inApp", "email"], "A certificate expires in {days} days", "{certificate} for {member}.", "Compliance reminder", "Owners and admins"],
  ],
};

/** Delivery log: [template key, recipient, channel, status, payload, detail, hours ago]. */
export type NotifyLogSeed = [template: string, recipient: string, channel: NotifyChannel, status: "delivered" | "queued" | "held_quiet_hours" | "failed" | "suppressed", payload: string, detail: string, hoursAgo: number];

export const NOTIFY_LOG: Record<NotifySuite, NotifyLogSeed[]> = {
  campconnect: [
    ["bus.delay", "Noor Haddad (House 214)", "push", "delivered", "Bus update from Stephanie", "Ride audience: 4 families and 2 personnel on the Bus 2 morning ride", 1],
    ["bus.delay", "Grace Okafor (volunteer)", "push", "delivered", "Bus update from Stephanie", "On duty for this ride", 1],
    ["bus.delay", "Priya Nair (House 305)", "push", "suppressed", "—", "Not on this ride: not sent", 1],
    ["event.reminder", "Karim Haddad", "email", "held_quiet_hours", "Family movie night starts Saturday", "Quiet hours 22:00 to 07:00: goes at 07:00", 9],
    ["marketplace.quote", "Samir Tanaka", "email", "delivered", "New quote in CampConnect", "Requester", 20],
    ["safety.notice", "Fatima Saleh", "push", "failed", "Water off in Block C, 10:00 to 12:00", "Device unreachable (offline). Delivered in-app instead.", 50],
  ],
  homeconnect: [
    ["staff.checkin", "Adjoa Asante", "push", "delivered", "Update from Asante household", "Household manager", 2],
    ["children.pickup", "Kofi Asante", "push", "delivered", "Reminder from Asante household", "Adult in the household", 3],
    ["services.update", "Adjoa Asante", "email", "queued", "Service update", "Daily digest at 18:00", 2],
  ],
  businessconnect: [
    ["marketplace.request", "Hassan Rahman", "push", "delivered", "New request in BusinessConnect", "Owner", 1],
    ["jobs.assigned", "Sofia Reyes", "push", "delivered", "You have a new job", "Assigned team member", 6],
    ["money.paid", "Priyanka Nair", "email", "delivered", "Payment received", "Finance", 26],
    ["compliance.expiring", "Claire Dubois", "email", "failed", "Compliance reminder", "Mailbox full. Retrying in 1 hour.", 70],
  ],
};

/** Devices: [id, name, platform, browser, added days ago, last seen hours ago]. Every person starts with these two. */
export const NOTIFY_DEVICES: [id: string, name: string, platform: "ios" | "android" | "desktop", browser: string, addedDaysAgo: number, lastSeenHoursAgo: number][] = [
  ["dev_phone", "iPhone (home screen app)", "ios", "Safari", 40, 2],
  ["dev_laptop", "MacBook", "desktop", "Chrome", 120, 30],
];

/** BusinessConnect automations: [id, name, trigger, action, channels, offset hours, enabled, runs in 7 days, last run hours ago]. */
export const NOTIFY_AUTOMATIONS: [id: string, name: string, trigger: string, action: string, channels: NotifyChannel[], offsetHours: number, enabled: boolean, runs7d: number, lastRunHoursAgo: number | null][] = [
  ["au_booking_reminder", "Booking reminder", "A booking is coming up", "Remind the client and the assigned team member", ["email", "push"], -24, true, 18, 3],
  ["au_quote_followup", "Quote follow-up", "A quote is still open", "Email the client a reminder with the quote link", ["email"], 72, true, 4, 26],
  ["au_invoice_overdue", "Overdue invoice reminder", "An invoice passes its due date", "Email the client; tell finance in-app", ["email", "inApp"], 24, true, 2, 50],
  ["au_cert_expiry", "Certificate expiry", "A team certificate is about to expire", "Tell the member and the owner", ["inApp", "email"], -336, true, 1, 120],
  ["au_review_ask", "Review request", "A job is completed", "Ask the client for a review", ["email"], 2, false, 0, null],
];
