import { TriangleAlertIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { formatInZone } from "@/lib/format/date";

/** Grace period or suspension notice. Data export always stays available (docs/screens.md BIL-01). */
export function SuspensionBanner({
  status,
  graceEndsAt,
  exportHref,
  timeZone = "UTC",
}: {
  status: "grace" | "suspended" | "active";
  graceEndsAt?: string;
  exportHref: string;
  timeZone?: string;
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
          ? `Your camp's payment is overdue. Pay by ${graceEndsAt ? formatInZone(graceEndsAt, "dateLong", timeZone) : "the end of the grace period"} to keep every feature.`
          : "Your camp's subscription is suspended. Residents can still read and export their data. Ask your camp admin to renew."}
      </p>
      <ButtonLink href={exportHref} variant="outline" size="sm">
        Export data
      </ButtonLink>
    </div>
  );
}
