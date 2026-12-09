import type { StatusKey } from "@/components/shared/display/status";
import type { LedgerType, RedemptionStatus, UnavailableReason } from "@/lib/api/domains/rewards/types";

export const redemptionStatus: Record<RedemptionStatus, { status: StatusKey; label: string }> = {
  pending: { status: "pending", label: "Pending" },
  approved: { status: "approved", label: "Approved" },
  fulfilled: { status: "fulfilled", label: "Fulfilled" },
  declined: { status: "declined", label: "Declined" },
  cancelled: { status: "cancelled", label: "Cancelled" },
};

export const ledgerTypeOptions: { value: LedgerType; label: string }[] = [
  { value: "earn", label: "Earned" },
  { value: "redemption", label: "Redeemed" },
  { value: "reversal", label: "Reversal" },
  { value: "adjustment", label: "Adjustment" },
];

export const pointsText = (n: number) => `${new Intl.NumberFormat("en-GB").format(n)} ${Math.abs(n) === 1 ? "point" : "points"}`;
/** +50 / −500 with a real minus sign. */
export const signedPoints = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${new Intl.NumberFormat("en-GB").format(Math.abs(n))}`;

export const unavailableText = (reason: UnavailableReason, shortBy: number) =>
  ({ out_of_stock: "Out of stock", limit_reached: "You've reached the limit for this reward", insufficient_points: `You need ${pointsText(shortBy)} more` })[reason];
