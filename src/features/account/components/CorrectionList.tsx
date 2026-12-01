"use client";

import { ClipboardListIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { useOnline } from "@/hooks/use-online";
import { CORRECTION_FIELDS, type Correction, type CorrectionStatus, type HouseholdMember } from "@/lib/api/domains/account/types";
import { withdrawCorrectionAction } from "../actions";
import { failure, success } from "./toast";

const statusKey: Record<CorrectionStatus, { key: "pending" | "approved" | "rejected" | "archived"; label: string }> = {
  open: { key: "pending", label: "Open" },
  approved: { key: "approved", label: "Approved" },
  rejected: { key: "rejected", label: "Rejected" },
  withdrawn: { key: "archived", label: "Withdrawn" },
};

function title(c: Correction, members: HouseholdMember[]) {
  const what = CORRECTION_FIELDS.find((f) => f.value === c.field)?.label ?? "Other";
  const who = c.memberId ? members.find((m) => m.personId === c.memberId)?.name : undefined;
  return who ? `${what}: ${who}` : what;
}

/** "Correction requests": what, requested value, date, status and the admin's reason when rejected. */
export function CorrectionList({
  items,
  members,
  campId,
  timeZone,
}: {
  items: Correction[];
  members: HouseholdMember[];
  campId: string;
  timeZone: string;
}) {
  const router = useRouter();
  const online = useOnline();
  if (items.length === 0)
    return (
      <EmptyState
        icon={ClipboardListIcon}
        title="No correction requests"
        description="Correction requests show here. You haven't asked for any changes."
      />
    );
  return (
    <ul className="space-y-2" aria-label="Correction requests">
      {items.map((c) => {
        const s = statusKey[c.status];
        const label = title(c, members);
        return (
          <li key={c.id}>
            <Item variant="outline" className="rounded-card bg-card" data-testid="correction">
              <ItemContent className="min-w-0">
                <ItemTitle className="flex flex-wrap items-center gap-2">
                  {label}
                  <StatusBadge status={s.key} label={s.label} size="sm" />
                </ItemTitle>
                <ItemDescription className="space-y-1">
                  {c.requestedValue ? <span className="block">Change to {c.requestedValue}</span> : null}
                  {c.note ? <span className="block">{c.note}</span> : null}
                  <span className="block">
                    Requested <DateText value={c.createdAt} format="date" timeZone={timeZone} />
                  </span>
                  {c.status === "rejected" && c.reason ? <span className="block text-foreground">Reason: {c.reason}</span> : null}
                </ItemDescription>
              </ItemContent>
              {c.status === "open" ? (
                <ItemActions>
                  <ConfirmDialog
                    trigger={
                      <Button variant="outline" className="min-h-11" disabled={!online} aria-label={`Withdraw request: ${label}`}>
                        Withdraw
                      </Button>
                    }
                    title="Withdraw this request?"
                    description="Your camp admin won't review it. You can send a new request later."
                    confirmLabel="Withdraw request"
                    onConfirm={async () => {
                      const result = await withdrawCorrectionAction(campId, c.id);
                      router.refresh();
                      if (!result.ok) {
                        failure(
                          result.problem.code === "already_decided" ? "Request already decided" : "Couldn't withdraw",
                          result.problem.code === "already_decided"
                            ? "Your camp admin decided this request a moment ago."
                            : (result.problem.detail ?? "Try again in a moment."),
                        );
                        return;
                      }
                      success("Request withdrawn");
                    }}
                  />
                </ItemActions>
              ) : null}
            </Item>
          </li>
        );
      })}
    </ul>
  );
}
