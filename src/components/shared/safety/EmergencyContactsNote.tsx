import { PhoneIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import { cn } from "@/lib/utils";

export const EMERGENCY_FALLBACK = "Contact your local emergency services and the camp's security office.";

/** `tel:` target from a display number: keeps the leading + and digits only. */
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export type EmergencyContactsNoteProps = {
  /** Camp-configured contacts from GET /camps/{campId}/guide/emergency-contacts. Empty shows neutral wording. */
  contacts?: EmergencyContact[];
  className?: string;
};

/**
 * Safety guidance that never hardcodes a phone number (decision D-039): the camp's own emergency contacts as
 * `tel:` links with 44px targets, or neutral wording when the camp hasn't configured any.
 */
export function EmergencyContactsNote({ contacts = [], className }: EmergencyContactsNoteProps) {
  if (!contacts.length) return <p className={cn("text-sm", className)}>{EMERGENCY_FALLBACK}</p>;
  return (
    <ul aria-label="Camp emergency contacts" className={cn("flex flex-col gap-2", className)}>
      {contacts.map((c) => (
        <li key={`${c.label}-${c.phone}`} className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div className="min-w-0 text-sm">
            <p className="font-medium">{c.label}</p>
            {c.note ? <p className="text-muted-foreground">{c.note}</p> : null}
          </div>
          <a href={telHref(c.phone)} className={cn(buttonVariants({ variant: "outline" }), "h-11 min-h-11 shrink-0 tabular-nums")}>
            <PhoneIcon aria-hidden />
            Call {c.phone}
          </a>
        </li>
      ))}
    </ul>
  );
}
