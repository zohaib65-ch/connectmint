import {
  BookOpenIcon,
  BusFrontIcon,
  CalendarPlusIcon,
  ChartColumnIcon,
  HandHeartIcon,
  HouseIcon,
  NotebookPenIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import type { ActionCategory, AgentIcon, AgentRoleGroup } from "@/lib/api/domains/ai/types";
import type { Problem } from "@/lib/api/problem";

export const agentIcons: Record<AgentIcon, LucideIcon> = {
  guide: BookOpenIcon,
  event: CalendarPlusIcon,
  committee: NotebookPenIcon,
  finance: WalletIcon,
  bus: BusFrontIcon,
  household: HouseIcon,
  welcome: HandHeartIcon,
  insights: ChartColumnIcon,
};

export const roleGroupLabels: Record<AgentRoleGroup, string> = {
  everyone: "For everyone",
  committees: "Committees",
  finance: "Finance",
  bus: "Bus duty",
  household: "Your household",
  admin: "Camp admin",
};

export const roleGroupOrder: AgentRoleGroup[] = ["everyone", "committees", "finance", "bus", "household", "admin"];

/** The five brief categories carry a label; everything else is plain. */
export const categoryLabels: Partial<Record<ActionCategory, string>> = {
  spending: "Spending",
  emergency_alert: "Emergency alert",
  hiring: "Hiring",
  private_info: "Private information",
  staff_schedule: "Staff schedule",
};

export const AI_DISCLAIMER = "Connect AI can make mistakes. Check important details in the source.";
export const AI_OFFLINE = "You're offline. Connect to use Connect AI.";

/** Copy for the action errors the server can send back (AI-02 business rules). */
export function actionErrorText(p: Problem): string {
  switch (p.code) {
    case "self_approval_prohibited":
      return "You submitted this request, so camp policy doesn't let you approve it. Another approver needs to decide.";
    case "action_expired":
      return "This suggestion expired. Ask again to get a fresh one.";
    case "delegation_revoked":
      return "You no longer have permission to do this.";
    case "spending_limit_exceeded":
      return p.detail ?? "This is more than your remaining spending limit. Lower the amount or ask your camp admin.";
    default:
      if (p.status === 409) return `${p.detail ?? "Something changed since this was suggested."} Ask again to see the latest.`;
      if (p.status === 0) return "You're offline or the server didn't answer. Nothing was changed. Try again.";
      return p.detail ?? "This didn't work. Nothing was changed. Try again.";
  }
}

export function usageText(p: Problem): string {
  const current = (p.current ?? {}) as { retryAfter?: number; resetsOn?: string };
  if (p.code === "ai_quota_reached")
    return `Your camp has used this month's Connect AI allowance. It resets on ${current.resetsOn ?? "the 1st of next month"}.`;
  return `You've asked a lot of questions in a minute. Try again in ${current.retryAfter ?? 30} seconds.`;
}
