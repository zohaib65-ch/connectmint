"use client";

import { useOnline } from "@/hooks/use-online";
import type { ChildVisibility } from "@/lib/api/domains/privacy/types";

/** Children from the guardian-only endpoint; never kept for offline use. */
export function HouseholdChildren({ items }: { items: ChildVisibility[] }) {
  const online = useOnline();
  return (
    <section aria-labelledby="children-title" className="space-y-2">
      <h3 id="children-title" className="text-base font-medium">
        Children
      </h3>
      {!online ? (
        <p className="text-sm text-muted-foreground">Children&apos;s details aren&apos;t saved offline.</p>
      ) : (
        <ul className="space-y-1 text-sm">
          {items.map((c) => (
            <li key={c.childId}>
              {c.firstName}, {c.age}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
