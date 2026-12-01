import { LockIcon, ShieldOffIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "./EmptyState";

export type PermissionDeniedProps = {
  variant?: "role" | "tenant";
  /** Server-provided reason for role denials (shown as-is). */
  reason?: string;
  backHref?: string;
  backLabel?: string;
};

/**
 * Tenant denials use neutral copy so a URL never reveals whether a camp or record exists
 * (decision D-015, acceptance tests 1 and 15).
 */
export function PermissionDenied({
  variant = "role",
  reason,
  backHref = "/communities",
  backLabel = "Go to my communities",
}: PermissionDeniedProps) {
  const tenant = variant === "tenant";
  return (
    <EmptyState
      icon={tenant ? ShieldOffIcon : LockIcon}
      title={tenant ? "You don't have access to this community" : "You can't open this page"}
      description={
        tenant
          ? "This page belongs to a community you're not a member of, or the link is wrong. Open one of your own communities instead."
          : (reason ?? "Your role doesn't include this area. If you think you should have access, ask your camp admin.")
      }
      action={
        <ButtonLink variant="outline" href={backHref}>
          {backLabel}
        </ButtonLink>
      }
    />
  );
}
