import { CircleCheckIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { StatGroup } from "@/components/shared/data/StatGroup";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { HeadcountCard } from "@/features/home/components/HeadcountCard";
import type { AdminOverview as Overview, AttentionKey } from "@/lib/api/domains/admin/types";
import { formatInZone } from "@/lib/format/date";

const queues: Record<AttentionKey, { label: string; href: string; hint: string }> = {
  corrections: { label: "Correction requests", href: "/admin/residents/corrections", hint: "Residents asked to fix household details" },
  pending_households: { label: "Households to verify", href: "/admin/residents?status=pending_verification", hint: "Joined with a code and waiting for you" },
  staff_listings: { label: "Staff listings to verify", href: "/admin/staff-verification", hint: "Household staff directory" },
  moderation: { label: "Reports to review", href: "/admin/moderation", hint: "Posts and comments residents reported" },
  expiring_delegations: { label: "Delegations ending soon", href: "/admin/delegations?status=active", hint: "Within 14 days" },
  failed_imports: { label: "Failed imports", href: "/admin/residents/import", hint: "Fix the file and try again" },
};

/** Admin tools, grouped. `feature` hides a link the plan doesn't include; `key` hides one the viewer can't use. */
export const adminTools: { group: string; items: { label: string; href: string; description: string; feature?: string }[] }[] = [
  {
    group: "People",
    items: [
      { label: "Residents and households", href: "/admin/residents", description: "Add, verify, move and deactivate. CSV import." },
      { label: "Users and roles", href: "/admin/users", description: "Roles, suspensions and last activity." },
      { label: "Invitations and codes", href: "/admin/invitations", description: "Invite links and enrollment codes." },
      { label: "Committees", href: "/admin/committees", description: "Every committee, archive and restore." },
    ],
  },
  {
    group: "Coordinators and permissions",
    items: [
      { label: "Delegations", href: "/admin/delegations", description: "Appoint coordinators, change scope, revoke." },
      { label: "Roles and permissions", href: "/admin/permissions", description: "What each role can do." },
    ],
  },
  {
    group: "Content",
    items: [
      { label: "Branding", href: "/admin/branding", description: "Colour and logo with a live preview." },
      { label: "Camp Guide and School", href: "/admin/content", description: "Publish, unpublish and archive." },
      { label: "Policies", href: "/admin/policies", description: "Versions and revision dates." },
      { label: "Camp map", href: "/admin/map", description: "Upload and publish the map." },
      { label: "Moderation", href: "/admin/moderation", description: "Reported posts and comments." },
      { label: "Staff directory verification", href: "/admin/staff-verification", description: "Verify household staff listings.", feature: "marketplace" },
      { label: "AI knowledge sources", href: "/admin/ai-sources", description: "What Connect AI can read, and retention.", feature: "ai" },
    ],
  },
  {
    group: "Services",
    items: [
      { label: "Facilities setup", href: "/facilities", description: "Facilities, rules and approvers (FAC-04).", feature: "facilities" },
      { label: "Bus programme settings", href: "/bus/coordinator/term", description: "Term, rules and routes (BUS-10).", feature: "bus" },
      { label: "Maintenance routing", href: "/admin/maintenance-routing", description: "Who gets which request." },
    ],
  },
  {
    group: "Camp",
    items: [
      { label: "Settings", href: "/admin/settings", description: "Profile, locale, currency and features." },
      { label: "Billing", href: "/admin/billing", description: "Plan, usage, invoices and payment." },
      { label: "Data exports", href: "/admin/exports", description: "CSV and JSON exports." },
      { label: "Consolidated report", href: "/admin/consolidated", description: "Figures across all your camps.", feature: "reports.consolidated" },
      { label: "Security", href: "/admin/security", description: "Sessions and single sign-on." },
    ],
  },
];

export function AdminOverview({ data, base, features, timeZone }: { data: Overview; base: string; features: readonly string[]; timeZone: string }) {
  return (
    <div className="space-y-6">
      {data.campStatus !== "active" ? (
        <Alert variant={data.campStatus === "suspended" ? "destructive" : "default"}>
          <AlertTitle>{data.campStatus === "grace" ? "Payment overdue" : "Camp suspended"}</AlertTitle>
          <AlertDescription>
            {data.campStatus === "grace"
              ? `Pay by ${data.graceEndsAt ? formatInZone(data.graceEndsAt, "dateLong", timeZone) : "the end of the grace period"} to keep every feature.`
              : "Changes are paused until the subscription is renewed. Exports stay available."}{" "}
            <Link className="font-medium underline" href={`${base}/admin/billing`}>
              Open billing
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      {data.setupIncomplete.length ? (
        <SectionCard title="Finish setting up">
          <ul className="divide-y">
            {data.setupIncomplete.map((s) => (
              <li key={s.key}>
                <Link href={`${base}${s.href}`} className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm hover:underline">
                  {s.label}
                  <ChevronRightIcon aria-hidden className="size-4" />
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      <section aria-labelledby="queues-title" className="space-y-3">
        <h2 id="queues-title" className="text-base">
          Waiting for action
        </h2>
        {data.attention.length ? (
          <StatGroup
            label="Waiting for action"
            stats={data.attention.map((a) => ({ label: queues[a.key].label, value: a.count, href: `${base}${queues[a.key].href}`, hint: queues[a.key].hint }))}
          />
        ) : (
          <EmptyState icon={CircleCheckIcon} title="Nothing waiting" description="No corrections, verifications or reports need you right now." />
        )}
      </section>

      <HeadcountCard initial={data.headcount} base={base} isAdmin />

      <div className="grid gap-4 lg:grid-cols-2">
        {adminTools.map((g) => {
          const items = g.items.filter((i) => !i.feature || features.includes(i.feature));
          if (!items.length) return null;
          return (
            <SectionCard key={g.group} title={g.group}>
              <ul className="divide-y">
                {items.map((i) => (
                  <li key={i.href}>
                    <Link href={`${base}${i.href}`} className="flex min-h-11 items-center justify-between gap-3 py-2.5 hover:bg-muted/50">
                      <span>
                        <span className="block text-sm font-medium">{i.label}</span>
                        <span className="block text-[13px] text-muted-foreground">{i.description}</span>
                      </span>
                      <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            </SectionCard>
          );
        })}
      </div>
      <p className="text-[13px] text-muted-foreground">
        Need to hand part of this to someone else?{" "}
        <ButtonLink href={`${base}/admin/delegations/new`} variant="link" size="sm" className="h-auto p-0">
          Appoint a coordinator
        </ButtonLink>
      </p>
    </div>
  );
}
