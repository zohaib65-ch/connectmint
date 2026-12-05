import { ChevronRightIcon, PhoneIcon } from "lucide-react";
import Link from "next/link";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { EMERGENCY_FALLBACK, telHref } from "@/components/shared/safety/EmergencyContactsNote";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";

/**
 * Side-panel card like the Camp map card: the camp's first three emergency or office contacts with tap-to-call,
 * and a link to all contacts. Numbers come from the camp's configuration only (D-039: never hardcoded).
 */
export function GuideContactsCard({ contacts, allHref, headingLevel = 2 }: { contacts: EmergencyContact[]; allHref: string; headingLevel?: 2 | 3 }) {
  const top = contacts.slice(0, 3);
  return (
    <SectionCard title="Contacts" headingLevel={headingLevel}>
      <div className="flex flex-col gap-3">
        {top.length ? (
          <ul aria-label="Camp contacts" className="-mx-2 flex flex-col">
            {top.map((c) => (
              <li key={`${c.label}-${c.phone}`}>
                <a
                  href={telHref(c.phone)}
                  className="flex min-h-11 items-center gap-3 rounded-control px-2 py-1.5 hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-tile bg-secondary text-primary">
                    <PhoneIcon aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{c.label}</span>
                    <span className="block truncate text-[13px] text-muted-foreground tabular-nums">
                      <span className="sr-only">Call </span>
                      {c.phone}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{EMERGENCY_FALLBACK}</p>
        )}
        <Link href={allHref} className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-medium text-primary underline-offset-4 hover:underline">
          View all contacts
          <ChevronRightIcon aria-hidden className="size-4" />
        </Link>
      </div>
    </SectionCard>
  );
}
