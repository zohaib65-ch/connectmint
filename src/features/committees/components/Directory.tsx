"use client";

import { SearchIcon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { FilterSheet } from "@/components/shared/data/FilterSheet";
import { hrefWith, pageWindow } from "@/components/shared/data/url-params";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { Pagination, PaginationContent, PaginationItem } from "@/components/ui/pagination";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useOnline } from "@/hooks/use-online";
import { committeeTypes, type CommitteeSummary } from "@/lib/api/domains/committees/types";
import { typeLabels } from "../copy";
import { CommitteeIcon } from "./CommitteeIcon";
import { MembershipAction } from "./MembershipAction";
import { MetaLine } from "@/components/shared/display/MetaLine";

function csvToggle(csv: string, value: string, on: boolean) {
  const set = new Set(csv ? csv.split(",") : []);
  if (on) set.add(value);
  else set.delete(value);
  return [...set].join(",");
}

function CheckList({ name, values, csv, labels, set }: { name: string; values: readonly string[]; csv: string; labels: Record<string, string>; set: (v: string) => void }) {
  const chosen = new Set(csv ? csv.split(",") : []);
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">{name}</legend>
      {values.map((v) => (
        <div key={v} className="flex min-h-11 items-center gap-3">
          <Checkbox id={`${name}-${v}`} checked={chosen.has(v)} onCheckedChange={(on) => set(csvToggle(csv, v, !!on))} aria-labelledby={`${name}-${v}-l`} />
          <Label id={`${name}-${v}-l`} htmlFor={`${name}-${v}`}>
            {labels[v]}
          </Label>
        </div>
      ))}
    </fieldset>
  );
}

export function CommitteeRow({ c, base, campId, verified }: { c: CommitteeSummary; base: string; campId: string; verified: boolean }) {
  return (
    <Item className="flex-wrap sm:flex-nowrap">
      <ItemMedia>
        <CommitteeIcon icon={c.icon} />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="flex flex-wrap items-center gap-2">
          <Link href={`${base}/committees/${c.id}`} className="font-medium hover:underline">
            {c.name}
          </Link>
          <Badge variant="outline">{c.visibility === "public" ? "Public" : "Private"}</Badge>
          {c.status === "paused" ? <StatusBadge status="pending" label="Paused" size="sm" /> : null}
          {c.status === "archived" ? <StatusBadge status="archived" size="sm" /> : null}
        </ItemTitle>
        <ItemDescription>
          <MetaLine>
            {typeLabels[c.type]}
            {c.memberCount !== undefined ? (
              <>
                <span className="tabular">{c.memberCount}</span> {c.memberCount === 1 ? "member" : "members"}
              </>
            ) : null}
            {c.parent ? `Subcommittee of ${c.parent.name}` : null}
          </MetaLine>
        </ItemDescription>
      </ItemContent>
      <ItemActions className="w-full sm:w-auto">
        <MembershipAction campId={campId} committee={c} isVerifiedAdult={verified} fullWidth />
      </ItemActions>
    </Item>
  );
}

/** COM-01 list with search, All / My committees, filters and paging. Offline, search filters the cached rows. */
export function Directory({
  items,
  total,
  page,
  pageSize,
  base,
  campId,
  verified,
  canCreate,
  filtered,
}: {
  items: CommitteeSummary[];
  total: number;
  page: number;
  pageSize: number;
  base: string;
  campId: string;
  verified: boolean;
  canCreate: boolean;
  filtered: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const view = params.get("view") === "mine" ? "mine" : "all";
  const [q, setQ] = useState(params.get("q") ?? "");

  useEffect(() => {
    if (!online) return;
    const current = params.get("q") ?? "";
    if (q.trim() === current) return;
    const t = setTimeout(() => router.replace(hrefWith(pathname, params, { q: q.trim() || null, page: null })), 350);
    return () => clearTimeout(t);
  }, [q, online, params, pathname, router]);

  const rows = useMemo(() => {
    if (online) return items;
    const needle = q.trim().toLowerCase();
    return needle ? items.filter((c) => c.name.toLowerCase().includes(needle)) : items;
  }, [items, online, q]);

  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  let empty = null;
  if (!rows.length) {
    if (view === "mine" && !filtered)
      empty = (
        <EmptyState
          icon={UsersIcon}
          title="Committees you join show here"
          description="You haven't joined one yet."
          action={<ButtonLink href={hrefWith(pathname, params, { view: null, page: null })}>Browse all committees</ButtonLink>}
        />
      );
    else if (filtered || view === "mine")
      empty = (
        <EmptyState
          icon={SearchIcon}
          title="No committees match your search"
          description="Try another name or clear the filters."
          action={
            <Button variant="outline" onClick={() => router.push(view === "mine" ? `${pathname}?view=mine` : pathname)}>
              Clear filters
            </Button>
          }
        />
      );
    else
      empty = (
        <EmptyState
          icon={UsersIcon}
          title="Committees show here"
          description={canCreate ? "Your camp hasn't set up any committees yet." : "Your camp hasn't set up any committees yet. Ask your camp admin to add one."}
          action={canCreate ? <ButtonLink href={`${base}/committees/new`}>Create committee</ButtonLink> : undefined}
        />
      );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <InputGroup className="h-11 md:max-w-sm">
          <InputGroupAddon>
            <SearchIcon aria-hidden />
          </InputGroupAddon>
          <InputGroupInput aria-label="Search committees" placeholder="Search committees" value={q} onChange={(e) => setQ(e.target.value)} />
        </InputGroup>
        <div className="flex items-center gap-2">
          <ToggleGroup
            value={[view]}
            onValueChange={(v: string[]) => {
              const next = v[0];
              if (!next) return;
              router.push(hrefWith(pathname, params, { view: next === "mine" ? "mine" : null, page: null }));
            }}
            aria-label="Which committees"
          >
            <ToggleGroupItem value="all" className="min-h-11">
              All
            </ToggleGroupItem>
            <ToggleGroupItem value="mine" className="min-h-11">
              My committees
            </ToggleGroupItem>
          </ToggleGroup>
          <FilterSheet keys={["type", "visibility", "status"]} title="Filter" description="Show committees by type, visibility and status.">
            {(draft, set) => (
              <>
                <CheckList name="Type" values={committeeTypes} csv={draft.type ?? ""} labels={typeLabels} set={(v) => set("type", v)} />
                <CheckList
                  name="Visibility"
                  values={["public", "private"]}
                  csv={draft.visibility ?? ""}
                  labels={{ public: "Public", private: "Private" }}
                  set={(v) => set("visibility", v.includes(",") ? "" : v)}
                />
                <CheckList
                  name="Status"
                  values={["active", "paused", "archived"]}
                  csv={draft.status ?? ""}
                  labels={{ active: "Active", paused: "Paused", archived: "Archived" }}
                  set={(v) => set("status", v)}
                />
                <p className="text-[13px] text-muted-foreground">With no status chosen, active and paused committees show.</p>
              </>
            )}
          </FilterSheet>
        </div>
      </div>

      {empty ?? (
        <ItemGroup className="rounded-card border bg-card shadow-card">
          {rows.map((c) => (
            <CommitteeRow key={c.id} c={c} base={base} campId={campId} verified={verified} />
          ))}
        </ItemGroup>
      )}

      {pageCount > 1 ? (
        <Pagination>
          <PaginationContent>
            {pageWindow(page, pageCount).map((p, i) =>
              p === null ? (
                <PaginationItem key={`gap-${i}`}>…</PaginationItem>
              ) : (
                <PaginationItem key={p}>
                  <ButtonLink
                    href={hrefWith(pathname, params, { page: p === 1 ? null : String(p) })}
                    variant={p === page ? "outline" : "ghost"}
                    aria-current={p === page ? "page" : undefined}
                    className="min-h-11 min-w-11"
                  >
                    {p}
                  </ButtonLink>
                </PaginationItem>
              ),
            )}
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
}
