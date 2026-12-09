import { TriangleAlertIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { formatInZone } from "@/lib/format/date";

/** Grace period or suspension notice. Data export always stays available (docs/screens.md BIL-01). */
export function SuspensionBanner({
  status,
  graceEndsAt,
  exportHref,
  timeZone = "UTC",
  isAdmin = false,
  billingHref,
}: {
  status: "grace" | "suspended" | "active";
  graceEndsAt?: string;
  exportHref: string;
  timeZone?: string;
  /** Admins with billing.manage get the payment link and admin wording; everyone else is told to ask an admin. */
  isAdmin?: boolean;
  billingHref?: string;
}) {
  if (status === "active") return null;
  const grace = status === "grace";
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-3 border-b px-4 py-2 text-sm ${grace ? "border-attention bg-attention-soft" : "border-destructive bg-destructive-soft"}`}
    >
      <TriangleAlertIcon aria-hidden className="size-4 shrink-0" />
      <p className="flex-1">
        {grace
          ? isAdmin
            ? `Your camp's payment is overdue. Pay by ${graceEndsAt ? formatInZone(graceEndsAt, "dateLong", timeZone) : "the end of the grace period"} to keep every feature.`
            : `Your camp's subscription payment is overdue. Everything still works until ${graceEndsAt ? formatInZone(graceEndsAt, "dateLong", timeZone) : "the end of the grace period"}. Your camp admin has been told.`
          : isAdmin
            ? "Your camp's subscription is suspended, so changes are paused. Renew to restore every feature. Data export stays available."
            : "Your camp's subscription is suspended. Residents can still read and export their data. Ask your camp admin to renew."}
      </p>
      {isAdmin && billingHref ? (
        <ButtonLink href={billingHref} size="sm">
          {grace ? "Pay now" : "Renew"}
        </ButtonLink>
      ) : null}
      <ButtonLink href={exportHref} variant="outline" size="sm">
        Export data
      </ButtonLink>
    </div>
  );
}
