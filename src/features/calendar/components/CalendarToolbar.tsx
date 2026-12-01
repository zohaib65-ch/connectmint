import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ButtonGroup } from "@/components/ui/button-group";
import { JumpToDate } from "./JumpToDate";
import { hrefFor, shiftDate, type CalendarParams } from "../calendar-params";

/** Today, previous, next, range label, Month/Week (desktop) and Jump to date. Everything is a URL. */
export function CalendarToolbar({
  params,
  today,
  rangeLabel,
  filters,
}: {
  params: CalendarParams;
  today: string;
  rangeLabel: string;
  filters: React.ReactNode;
}) {
  const unit = params.view === "week" ? "week" : "month";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ButtonLink href={hrefFor(params, { date: today, item: undefined })} variant="outline" className="h-11">
        Today
      </ButtonLink>
      <ButtonGroup>
        <ButtonLink
          href={hrefFor(params, { date: shiftDate(params, -1), item: undefined })}
          variant="outline"
          size="icon"
          className="size-11"
          aria-label={`Previous ${unit}`}
        >
          <ChevronLeftIcon aria-hidden />
        </ButtonLink>
        <ButtonLink
          href={hrefFor(params, { date: shiftDate(params, 1), item: undefined })}
          variant="outline"
          size="icon"
          className="size-11"
          aria-label={`Next ${unit}`}
        >
          <ChevronRightIcon aria-hidden />
        </ButtonLink>
      </ButtonGroup>
      <p className="min-w-0 font-heading text-lg font-semibold" aria-live="polite">
        {rangeLabel}
      </p>
      <div className="ml-auto flex flex-wrap items-center gap-2">
        <nav aria-label="Calendar view" className="hidden lg:block">
          <ButtonGroup>
            {(["month", "week"] as const).map((v) => (
              <ButtonLink
                key={v}
                href={hrefFor(params, { view: v, item: undefined })}
                variant={params.view === v ? "default" : "outline"}
                className="h-11"
                aria-current={params.view === v ? "page" : undefined}
              >
                {v === "month" ? "Month" : "Week"}
              </ButtonLink>
            ))}
          </ButtonGroup>
        </nav>
        <JumpToDate date={params.date} />
        {filters}
      </div>
    </div>
  );
}
