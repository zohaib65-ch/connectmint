"use client";

import { SearchIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Field, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { useOnline } from "@/hooks/use-online";
import { CampAvatar } from "./CampAvatar";

export type MembershipRow = {
  campId: string;
  slug: string;
  name: string;
  initials: string;
  brandColor: string;
  logoUrl?: string;
  roleLabels: string[];
  status: "active" | "grace" | "suspended" | "pending_verification";
  current: boolean;
};

/** Memberships as Item rows: logo, roles and status. Search appears above 6 rows. */
export function MembershipList({ rows }: { rows: MembershipRow[] }) {
  const online = useOnline();
  const [query, setQuery] = useState("");
  const [cached, setCached] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (online || !("caches" in window)) return;
    // Offline: a camp opens only when its Home is in the cache.
    void Promise.all(rows.map(async (r) => ((await caches.match(`/c/${r.slug}/home`).catch(() => undefined)) ? r.slug : null))).then(
      (found) => setCached(new Set(found.filter((s): s is string => s !== null))),
    );
  }, [online, rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? rows.filter((r) => r.name.toLowerCase().includes(q)) : rows;
  }, [rows, query]);

  return (
    <div className="space-y-4">
      {rows.length > 6 ? (
        <Field>
          <FieldLabel htmlFor="community-search" className="sr-only">
            Search your communities
          </FieldLabel>
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              id="community-search"
              type="search"
              placeholder="Search by name"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="text-base md:text-sm"
            />
          </InputGroup>
        </Field>
      ) : null}
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          No communities match &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ItemGroup className="divide-y rounded-card border bg-card shadow-card">
          {shown.map((m) => {
            const pending = m.status === "pending_verification";
            const offlineBlocked = !online && !cached.has(m.slug);
            return (
              <Item key={m.campId} className="min-h-14 flex-wrap">
                <ItemMedia>
                  <CampAvatar camp={m} size="sm" />
                </ItemMedia>
                <ItemContent>
                  <ItemTitle className="flex flex-wrap items-center gap-2">
                    {m.name}
                    {m.current ? <Badge variant="outline">Current</Badge> : null}
                    {pending ? <StatusBadge status="pending_verification" label="Waiting for verification" size="sm" /> : null}
                    {m.status === "suspended" ? <StatusBadge status="cancelled" label="Suspended" size="sm" /> : null}
                  </ItemTitle>
                  {pending ? (
                    <ItemDescription>{m.name} admins are verifying your household.</ItemDescription>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {m.roleLabels.map((r) => (
                        <Badge key={r} variant="secondary">
                          {r}
                        </Badge>
                      ))}
                    </div>
                  )}
                </ItemContent>
                {pending ? null : (
                  <ItemActions className="flex-col items-end gap-1">
                    {offlineBlocked ? (
                      <span className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to open this community.</span>
                    ) : (
                      <ButtonLink href={`/c/${m.slug}/home`} variant="outline" className="min-h-11">
                        Open community<span className="sr-only">: {m.name}</span>
                      </ButtonLink>
                    )}
                  </ItemActions>
                )}
              </Item>
            );
          })}
        </ItemGroup>
      )}
    </div>
  );
}
