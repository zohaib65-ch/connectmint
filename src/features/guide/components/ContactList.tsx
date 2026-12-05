import { MailIcon, PhoneIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { telHref } from "@/components/shared/safety/EmergencyContactsNote";
import type { GuideContact } from "@/lib/api/domains/guide/types";
import { cn } from "@/lib/utils";

/** Contacts with role, hours and plain tel:/mailto: links styled as outline buttons (business rule 12). */
export function ContactList({ contacts }: { contacts: GuideContact[] }) {
  const action = cn(buttonVariants({ variant: "outline" }), "h-11 w-full sm:w-auto");
  return (
    <ul aria-label="Contacts" className="divide-y rounded-card border bg-card shadow-card">
      {contacts.map((c) => (
        <li key={c.id} className="flex flex-col gap-3 p-4">
          <div>
            <h2 className="text-base">{c.name}</h2>
            <p className="text-sm text-muted-foreground">{c.role}</p>
            {c.hours ? <p className="text-sm text-muted-foreground">{c.hours}</p> : null}
          </div>
          {c.phone || c.email ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              {c.phone ? (
                <a href={telHref(c.phone)} className={cn(action, "tabular-nums")}>
                  <PhoneIcon aria-hidden />
                  Call {c.phone}
                </a>
              ) : null}
              {c.email ? (
                <a href={`mailto:${c.email}`} className={action}>
                  <MailIcon aria-hidden />
                  Email {c.name}
                </a>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
