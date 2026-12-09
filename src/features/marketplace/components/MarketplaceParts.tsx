"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { BadgeCheckIcon, CalendarClockIcon, ShieldCheckIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ContactRequest, TimeOfDay, VerificationCheck } from "@/lib/api/domains/marketplace/types";
import { PersonAvatar, newKey, useAction } from "../../common/client";
import { withdrawContactAction } from "../actions";
import { checkLabel, contactStatus, timesText, weekdayOptions, weekdaysText } from "../labels";

export function VerifiedBadge({ label = "Verified" }: { label?: string }) {
  return (
    <Badge variant="secondary" className="gap-1 bg-success-soft text-success">
      <BadgeCheckIcon aria-hidden />
      {label}
    </Badge>
  );
}

/** Provider card for the marketplace and staff directory grids. */
export function ProviderCard({
  name,
  photoUrl,
  headline,
  services,
  availability,
  href,
  action = "View profile",
  footnote,
}: {
  name: string;
  photoUrl?: string;
  headline?: string;
  services: string[];
  availability?: string;
  href: string;
  action?: string;
  footnote?: ReactNode;
}) {
  const extra = services.length - 3;
  return (
    <li className="flex flex-col rounded-card border bg-card p-4 shadow-card">
      <div className="flex items-start gap-3">
        <PersonAvatar name={name} photoUrl={photoUrl} className="size-14 text-base" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{name}</p>
          <div className="mt-1">
            <VerifiedBadge label="Verified by camp" />
          </div>
        </div>
      </div>
      {headline ? <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{headline}</p> : null}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {services.slice(0, 3).map((s) => (
          <Badge key={s} variant="secondary">
            {s}
          </Badge>
        ))}
        {extra > 0 ? <Badge variant="outline">+{extra} more</Badge> : null}
      </div>
      <div className="mt-3 flex-1 text-sm text-muted-foreground">
        {availability ? (
          <p className="flex items-center gap-1.5">
            <CalendarClockIcon aria-hidden className="size-4 shrink-0 text-primary" />
            {availability}
          </p>
        ) : null}
        {footnote}
      </div>
      <ButtonLink href={href} variant="outline" className="mt-4 h-11 w-full" aria-label={`${action}: ${name}`}>
        {action}
      </ButtonLink>
    </li>
  );
}

export const providerGrid = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

/** Sideways-scrolling filter chips bound to one comma-separated URL param (single or multi select). */
export function ChipFilter({
  label,
  param,
  options,
  multiple = true,
}: {
  label: string;
  param: string;
  options: { value: string; label: string }[];
  multiple?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const value = (params.get(param) ?? "").split(",").filter(Boolean);
  return (
    <ToggleGroup
      multiple={multiple}
      aria-label={label}
      value={value}
      onValueChange={(v: string[]) => {
        const next = new URLSearchParams(params);
        if (v.length) next.set(param, v.join(","));
        else next.delete(param);
        next.delete("page");
        router.push(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
      }}
      className="w-max gap-2"
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className="h-11 rounded-full border bg-card px-4 data-[pressed]:border-primary data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/** Read-only weekdays and time-of-day labels. */
export function AvailabilitySummary({ weekdays, timesOfDay }: { weekdays: number[]; timesOfDay: TimeOfDay[] }) {
  return (
    <div className="flex flex-col gap-2">
      <ToggleGroup
        multiple
        variant="outline"
        size="sm"
        value={weekdays.map(String)}
        aria-label={`Available ${weekdaysText(weekdays)}`}
        className="pointer-events-none flex-wrap"
        disabled
      >
        {weekdayOptions.map((d) => (
          <ToggleGroupItem
            key={d.value}
            value={d.value}
            aria-label={d.ariaLabel}
            className="min-w-10 data-[pressed]:bg-primary data-[pressed]:text-primary-foreground disabled:opacity-100"
          >
            {d.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <span className="text-sm">{timesText(timesOfDay)}</span>
    </div>
  );
}

export function VerificationPanel({
  verifiedAt,
  verifiedByRole,
  checks,
  expiresAt,
  timeZone,
}: {
  verifiedAt: string;
  verifiedByRole?: string;
  checks: VerificationCheck[];
  expiresAt?: string;
  timeZone: string;
}) {
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <ShieldCheckIcon aria-hidden className="size-4 text-success" />
        <span>
          Verified by your camp on <DateText value={verifiedAt} format="date" timeZone={timeZone} />
        </span>
      </p>
      {verifiedByRole ? <p className="text-muted-foreground">Checked by: {verifiedByRole}</p> : null}
      <ul className="flex flex-col gap-1">
        {checks.map((c) => (
          <li key={c} className="flex items-center gap-2">
            <BadgeCheckIcon aria-hidden className="size-4 text-success" />
            {checkLabel[c]}
          </li>
        ))}
      </ul>
      {expiresAt ? <p className="text-muted-foreground">Verification expires {expiresAt}</p> : null}
    </div>
  );
}

/** A household request with status, dates and Open conversation or Withdraw. */
export function ContactRequestRow({
  r,
  campId,
  base,
  viewerId,
  timeZone,
  showListing = true,
}: {
  r: ContactRequest;
  campId: string;
  base: string;
  viewerId: string;
  timeZone: string;
  showListing?: boolean;
}) {
  const s = contactStatus[r.status];
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const { exec } = useAction();
  return (
    <Item variant="outline" className="flex-wrap items-start">
      <ItemContent className="min-w-0">
        <ItemTitle className="w-full flex-wrap justify-between">
          {showListing ? (
            <Link href={`${base}/marketplace/${r.listing.id}`} className="underline-offset-4 hover:underline">
              {r.listing.displayName}
            </Link>
          ) : (
            <span>Your request</span>
          )}
          <StatusBadge status={s.status} label={s.label} size="sm" />
        </ItemTitle>
        <ItemDescription>
          {r.service} · Sent <DateText value={r.sentAt} format="date" timeZone={timeZone} />
          {r.sentBy.id !== viewerId ? ` · Sent by ${r.sentBy.name.split(" ")[0]}` : null}
        </ItemDescription>
        {r.status === "sent" ? (
          <p className="text-sm text-muted-foreground">
            Waiting for a reply. It expires <DateText value={r.expiresAt} format="date" timeZone={timeZone} /> if there&apos;s no answer.
          </p>
        ) : null}
        {r.weekdays?.length ? <p className="text-sm text-muted-foreground">Days needed: {weekdaysText(r.weekdays)}</p> : null}
      </ItemContent>
      {r.status === "accepted" && r.conversationId ? (
        <ItemActions className="w-full md:w-auto">
          <ButtonLink href={`${base}/messages/${r.conversationId}`} variant="outline" className="min-h-11">
            Open conversation
          </ButtonLink>
        </ItemActions>
      ) : null}
      {r.status === "sent" ? (
        <ItemActions className="w-full md:w-auto">
          <Button
            variant="outline"
            className="min-h-11"
            onClick={() => {
              setKey(newKey());
              setOpen(true);
            }}
          >
            Withdraw request
          </Button>
        </ItemActions>
      ) : null}
      {open ? (
        <ConfirmDialog
          open
          onOpenChange={setOpen}
          title={`Withdraw your request to ${r.listing.displayName}?`}
          description="They won't be able to reply to it."
          confirmLabel="Withdraw request"
          cancelLabel="Keep request"
          tone="destructive"
          onConfirm={async () => {
            await exec("withdraw", () => withdrawContactAction({ campId, requestId: r.id, version: r.version, key }), {
              success: "Request withdrawn",
            });
          }}
        />
      ) : null}
    </Item>
  );
}
