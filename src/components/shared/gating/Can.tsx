import { cloneElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { blockedReason, can, type Access, type Scope } from "@/lib/permissions/access";

export type CanProps = {
  access: Access;
  permission: string;
  scope?: Scope;
  /** hide: the role can never do this. disable: allowed in principle but blocked now (reason shown). */
  fallback?: "hide" | "disable";
  children: ReactElement<{ disabled?: boolean }>;
};

/** Mirrors server permissions in the UI. Disabled controls always show why. */
export function Can({ access, permission, scope, fallback = "hide", children }: CanProps): ReactNode {
  const allowed = can(access, permission, scope);
  const reason = blockedReason(access, permission, scope);
  if (allowed && !reason) return children;
  if (fallback === "hide" && !reason) return null;
  if (!isValidElement(children)) return null;
  const text = reason ?? "Your role can't do this.";
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Tooltip>
        <TooltipTrigger render={<span tabIndex={0} className="inline-flex" />}>{cloneElement(children, { disabled: true })}</TooltipTrigger>
        <TooltipContent>{text}</TooltipContent>
      </Tooltip>
      <span className="text-[13px] text-muted-foreground">{text}</span>
    </span>
  );
}
