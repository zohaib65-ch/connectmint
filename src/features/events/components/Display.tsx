import { InfoIcon, MegaphoneIcon } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MoneyText } from "@/components/shared/display/MoneyText";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { EventBudget, EventDetail } from "@/lib/api/domains/events/types";
import { stageName } from "../labels";

export function OfficialLabel() {
  return (
    <span className="inline-flex items-center gap-1 text-sm text-muted-foreground">
      <MegaphoneIcon aria-hidden className="size-4" />
      Official
    </span>
  );
}

/** Managers and reviewers, before publishing: where the approval stands. */
export function EventStatusBanner({ event: e, base }: { event: EventDetail; base: string }) {
  if (!e.viewer.canViewApproval) return null;
  if (!["draft", "committee_review", "parallel_review", "in_revision", "approved"].includes(e.status)) return null;
  const text =
    e.status === "draft"
      ? e.submittedEver
        ? "Draft. The submission was withdrawn."
        : "Draft. Submit it to start committee review."
      : e.status === "committee_review"
        ? "In committee review."
        : e.status === "parallel_review"
          ? "In finance and facility review."
          : e.status === "approved"
            ? "Approved and ready to publish."
            : `Returned for revision${e.latestReturn ? ` by ${stageName[e.latestReturn.stage]} review: ${e.latestReturn.comment}` : "."}`;
  return (
    <Alert className={e.status === "in_revision" ? "mb-6 border-attention bg-attention-soft" : "mb-6"}>
      <InfoIcon aria-hidden />
      <AlertTitle>{text}</AlertTitle>
      <AlertDescription>
        <Link className="underline" href={`${base}/events/${e.id}/approval`}>
          View approval
        </Link>
      </AlertDescription>
    </Alert>
  );
}

export function BudgetReservationCard({ budget, timeZone, financeHref }: { budget: EventBudget; timeZone: string; financeHref?: string }) {
  return (
    <SectionCard title="Budget">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Requested</dt>
        <dd>
          <MoneyText value={budget.requested} />
        </dd>
        <dt className="text-muted-foreground">Reserved</dt>
        <dd>{budget.reserved ? <MoneyText value={budget.reserved} /> : "Nothing yet"}</dd>
        {budget.allocation ? (
          <>
            <dt className="text-muted-foreground">Allocation</dt>
            <dd>{budget.allocation.name}</dd>
          </>
        ) : null}
        <dt className="text-muted-foreground">State</dt>
        <dd>
          {budget.state === "reserved" && budget.reservedAt ? (
            <>
              Reserved on <DateText value={budget.reservedAt} format="date" timeZone={timeZone} />
            </>
          ) : budget.state === "released" && budget.releasedAt ? (
            <>
              Released on <DateText value={budget.releasedAt} format="date" timeZone={timeZone} />
            </>
          ) : (
            "Not reserved yet"
          )}
        </dd>
      </dl>
      <p className="mt-2 text-sm text-muted-foreground">{budget.purpose}</p>
      {financeHref ? (
        <ButtonLink variant="link" className="mt-1 px-0" href={financeHref}>
          View in expenses
        </ButtonLink>
      ) : null}
    </SectionCard>
  );
}
