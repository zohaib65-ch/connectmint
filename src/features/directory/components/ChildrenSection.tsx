"use client";

import { RotateCcwIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useOnline } from "@/hooks/use-online";
import { loadChildrenAction } from "../actions";

type Child = { id: string; firstName: string; age?: number };
type State = { kind: "loading" } | { kind: "hidden" } | { kind: "error" } | { kind: "ready"; items: Child[] };

/**
 * "Children" on DIR-05. Rendered only when the household says `viewer.canViewChildren`. Fetched per view through a
 * Server Action (never part of the cached page, never stored in the Cache API or IndexedDB) and held only in memory.
 * A 403 or an empty list hides the section entirely, so no one learns whether the household has children.
 * No child data goes to a URL, log, toast or aria-live region.
 */
export function ChildrenSection({ campId, householdId }: { campId: string; householdId: string }) {
  const online = useOnline();
  const [state, setState] = useState<State>({ kind: "loading" });

  const load = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const res = await loadChildrenAction({ campId, householdId });
      if (res.ok) setState(res.data.length ? { kind: "ready", items: res.data } : { kind: "hidden" });
      else setState(res.problem.status === 403 || res.problem.status === 404 ? { kind: "hidden" } : { kind: "error" });
    } catch {
      setState({ kind: "error" });
    }
  }, [campId, householdId]);

  useEffect(() => {
    if (!online) return;
    let active = true;
    loadChildrenAction({ campId, householdId })
      .then((res) => {
        if (!active) return;
        if (res.ok) setState(res.data.length ? { kind: "ready", items: res.data } : { kind: "hidden" });
        else setState(res.problem.status === 403 || res.problem.status === 404 ? { kind: "hidden" } : { kind: "error" });
      })
      .catch(() => active && setState({ kind: "error" }));
    return () => {
      active = false;
      setState({ kind: "loading" }); // forget child data when leaving or going offline
    };
  }, [campId, householdId, online]);

  if (!online) return <p className="text-[13px] text-muted-foreground">Child details aren&apos;t available offline.</p>;
  if (state.kind === "hidden") return null;
  return (
    <SectionCard title="Children">
      <p className="mb-3 text-[13px] text-muted-foreground">Shown with each guardian&apos;s permission.</p>
      {state.kind === "loading" ? (
        <div className="space-y-2" aria-hidden>
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : state.kind === "error" ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span className="text-foreground">We couldn&apos;t load child details. Try again.</span>
            <Button variant="outline" size="sm" className="h-11" onClick={() => void load()}>
              <RotateCcwIcon aria-hidden />
              Try again
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <ItemGroup className="gap-0">
          {state.items.map((c) => (
            <Item key={c.id} size="sm" className="rounded-none border-0 border-b px-0 last:border-b-0">
              <ItemContent>
                <ItemTitle>{c.firstName}</ItemTitle>
              </ItemContent>
              {c.age !== undefined ? <span className="text-sm text-muted-foreground tabular">Age {c.age}</span> : null}
            </Item>
          ))}
        </ItemGroup>
      )}
    </SectionCard>
  );
}
