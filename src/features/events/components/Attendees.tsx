"use client";

import { MoreHorizontalIcon, SearchIcon, UsersIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DataTable, type DataColumn } from "@/components/shared/data/DataTable";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { DateText } from "@/components/shared/display/DateText";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldContent, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useIsMobile } from "@/hooks/use-mobile";
import type { RegistrationRow } from "@/lib/api/domains/events/types";
import { cancelRegistrationAction } from "../actions";
import { partyText, registrationBadge } from "../labels";
import { CheckInSheetBody } from "./CheckIn";
import { ControlledConfirm } from "./common";
import { MetaLine } from "@/components/shared/display/MetaLine";

export type AttendeeTab = "confirmed" | "waitlist" | "cancelled" | "attendance";

const EMPTY: Record<AttendeeTab, [string, string]> = {
  confirmed: ["Registered households show here", "No one has registered yet. Share the event from its page."],
  waitlist: ["Households waiting for a place show here", "The waitlist is empty."],
  cancelled: ["Cancelled registrations show here", "None so far."],
  attendance: ["Check-ins show here once the event starts", "Open check-in to start."],
};

export function AttendeeTable({
  campId,
  eventId,
  timeZone,
  tab,
  rows,
  page,
  pageSize,
  total,
  sort,
  canCancel,
  filtered,
}: {
  campId: string;
  eventId: string;
  timeZone: string;
  tab: AttendeeTab;
  rows: RegistrationRow[];
  page: number;
  pageSize: number;
  total: number;
  sort?: string;
  canCancel: boolean;
  filtered: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const mobile = useIsMobile();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [detail, setDetail] = useState<RegistrationRow | null>(null);
  const [cancelRow, setCancelRow] = useState<RegistrationRow | null>(null);
  const first = useRef(true);

  const go = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const term = q.trim();
    if (term.length === 1) return;
    const t = setTimeout(() => go({ q: term || null, page: null }), 300);
    return () => clearTimeout(t);
    // go depends on the current params; the debounce only follows the text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const status = (r: RegistrationRow) => {
    const b = registrationBadge[r.status];
    return <StatusBadge size="sm" status={b.status} label={r.status === "confirmed" ? "Confirmed" : b.label} />;
  };
  const columns: DataColumn<RegistrationRow>[] = [
    { id: "house", header: "Household", sortable: true, cell: (r) => <HouseChip number={r.houseNumber} /> },
    { id: "registrant", header: "Registrant", sortable: true, cell: (r) => r.registrant.name },
    { id: "party", header: "Party", cell: (r) => partyText(r.party) },
    { id: "createdAt", header: "Registered", sortable: true, cell: (r) => <DateText value={r.createdAt} format="datetime" timeZone={timeZone} /> },
    { id: "consent", header: "Consent", cell: (r) => (r.consent === "given" ? "Given" : r.consent === "missing" ? <span className="text-destructive">Missing</span> : "Not needed") },
    ...(tab === "waitlist" ? [{ id: "position", header: "Position", align: "end" as const, cell: (r: RegistrationRow) => <span className="tabular">{r.waitlistPosition}</span> }] : []),
    { id: "checkedIn", header: "Checked in", align: "end", cell: (r) => <span className="tabular">{`${r.checkedIn.count} of ${r.checkedIn.total}`}</span> },
    { id: "status", header: "Status", cell: status },
    { id: "actions", header: "Actions", cell: (r) => rowActions(r) },
  ];

  function rowActions(row: RegistrationRow) {
    return (
      <div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => setDetail(row)}>
          Details
        </Button>
        {canCancel && row.status !== "cancelled" ? (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button size="icon" variant="ghost" aria-label={`More for House ${row.houseNumber}`} className="size-9" />}>
              <MoreHorizontalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onClick={() => setCancelRow(row)}>
                Cancel registration
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={(v) => go({ tab: v === "confirmed" ? null : String(v), page: null, sort: null })}>
        <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <TabsList>
            <TabsTrigger value="confirmed">Confirmed</TabsTrigger>
            <TabsTrigger value="waitlist">Waitlist</TabsTrigger>
            <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
          </TabsList>
        </div>
      </Tabs>
      <div className="flex flex-wrap items-start gap-2">
        <Field className="min-w-0 flex-1 basis-60" data-invalid={q.trim().length === 1}>
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput type="search" aria-label="Search registrations" placeholder="Name or house number" value={q} onChange={(e) => setQ(e.target.value)} />
          </InputGroup>
          {q.trim().length === 1 ? <p className="text-sm text-destructive">Type at least 2 characters.</p> : null}
        </Field>
        <FilterSheet keys={["consent", "notIn", "children"]}>
          {(draft, set) => (
            <>
              <SwitchRow id="flt-consent" label="Consent missing" checked={draft.consent === "missing"} onChange={(v) => set("consent", v ? "missing" : "")} />
              <SwitchRow id="flt-notin" label="Not checked in" checked={draft.notIn === "1"} onChange={(v) => set("notIn", v ? "1" : "")} />
              <SwitchRow id="flt-children" label="Has children" checked={draft.children === "1"} onChange={(v) => set("children", v ? "1" : "")} />
            </>
          )}
        </FilterSheet>
      </div>
      <DataTable
        caption="Registrations"
        columns={columns}
        rows={rows}
        getRowId={(r) => r.id}
        page={page}
        pageSize={pageSize}
        total={total}
        sort={sort}
        mobileRow={(r) => (
          <div className="flex items-center gap-3">
            <HouseChip number={r.houseNumber} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{r.registrant.name}</p>
              <p className="text-sm text-muted-foreground">
                <MetaLine>
                  {partyText(r.party)}
                  {tab === "waitlist" && r.waitlistPosition ? `position ${r.waitlistPosition}` : null}
                  {tab === "attendance" ? `${r.checkedIn.count} of ${r.checkedIn.total} in` : null}
                </MetaLine>
              </p>
            </div>
            {status(r)}
            {rowActions(r)}
          </div>
        )}
        empty={
          filtered ? (
            <EmptyState icon={SearchIcon} title="No registrations match" description="Change or clear the search and filters." />
          ) : (
            <EmptyState icon={UsersIcon} title={EMPTY[tab][0]} description={EMPTY[tab][1]} />
          )
        }
      />

      <Sheet open={Boolean(detail)} onOpenChange={(o) => !o && setDetail(null)}>
        <SheetContent side={mobile ? "bottom" : "right"} className={mobile ? "rounded-t-overlay" : ""}>
          <SheetHeader>
            <SheetTitle className="font-heading">{detail ? `House ${detail.houseNumber}` : "Registration"}</SheetTitle>
            <SheetDescription>{detail ? `${detail.registrant.name}, ${partyText(detail.party)}` : null}</SheetDescription>
          </SheetHeader>
          <div className="overflow-y-auto px-4 pb-4">
            {detail ? <CheckInSheetBody campId={campId} eventId={eventId} registrationId={detail.id} timeZone={timeZone} onChanged={() => router.refresh()} readOnly /> : null}
          </div>
        </SheetContent>
      </Sheet>

      <ControlledConfirm
        open={Boolean(cancelRow)}
        onOpenChange={(o) => !o && setCancelRow(null)}
        title={`Cancel House ${cancelRow?.houseNumber ?? ""}'s registration?`}
        description="They're notified and their places go to the waitlist."
        confirmLabel="Cancel registration"
        tone="destructive"
        reason={{ label: "Reason", min: 10, max: 500, message: "Tell the household why (10 to 500 characters)." }}
        onConfirm={async (reason) => {
          if (!cancelRow) return;
          const res = await cancelRegistrationAction(campId, eventId, cancelRow.id, reason);
          if (!res.ok) {
            toast.add({ title: res.problem.code === "already_cancelled" ? "This registration was already cancelled." : (res.problem.detail ?? "That didn't work. Try again."), type: "error" });
            router.refresh();
            return;
          }
          toast.add({ title: "Registration cancelled", type: "success" });
          router.refresh();
        }}
      />
    </div>
  );
}

function SwitchRow({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <Field orientation="horizontal">
      <Switch id={id} checked={checked} onCheckedChange={(v) => onChange(Boolean(v))} aria-labelledby={`${id}-l`} />
      <FieldContent>
        <FieldLabel id={`${id}-l`} htmlFor={id}>
          {label}
        </FieldLabel>
      </FieldContent>
    </Field>
  );
}
