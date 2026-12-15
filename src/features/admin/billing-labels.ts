// Billing status labels shared by the camp billing screens and standalone HomeConnect billing (server-safe).

import type { SubscriptionStatus } from "@/lib/api/domains/billing/types";

export const subStatus: Record<SubscriptionStatus, { s: "verified" | "pending" | "overdue" | "late" | "revoked" | "cancelled"; l: string }> = {
  trialing: { s: "pending", l: "Trial" },
  active: { s: "verified", l: "Active" },
  past_due: { s: "overdue", l: "Payment failed" },
  grace: { s: "late", l: "Grace period" },
  suspended: { s: "revoked", l: "Suspended" },
  cancelled: { s: "cancelled", l: "Cancelled" },
};
export const invoiceStatus = { paid: { s: "paid", l: "Paid" }, open: { s: "pending", l: "Open" }, failed: { s: "overdue", l: "Failed" }, void: { s: "cancelled", l: "Void" } } as const;
