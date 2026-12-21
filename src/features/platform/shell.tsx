import "server-only";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PageState } from "@/components/shared/states/PageState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { platformSignOutAction } from "@/features/auth/actions";
import { LogOutIcon } from "lucide-react";
import type { Result } from "@/lib/api/problem";
import { getSession } from "@/lib/auth/session";

const tabs = [
  { id: "overview", label: "Overview", href: "/platform" },
  { id: "tenants", label: "Tenants", href: "/platform/tenants" },
  { id: "plans", label: "Plans", href: "/platform/plans" },
  { id: "invoices", label: "Invoices", href: "/platform/invoices" },
  { id: "support", label: "Support", href: "/platform/support" },
  { id: "marketplace", label: "Marketplace", href: "/platform/marketplace" },
  { id: "security", label: "Security", href: "/platform/security" },
];

/** Signed-out visitors go to login. Non-staff get the neutral 404 denial from the API (PageState). */
export async function requireSession(next: string) {
  const s = await getSession();
  if (!s.token) redirect(`/platform/login?next=${encodeURIComponent(next)}`);
}

/** The platform console's own shell (not a camp shell): brand, scope note, section tabs. */
export function PlatformFrame<T>({ active, title, description, result, children, breadcrumbs }: { active: string; title: string; description?: string; result: Result<T>; children: (data: T) => ReactNode; breadcrumbs?: { label: string; href?: string }[] }) {
  if (!result.ok && result.problem.status === 401) redirect("/platform/login");
  const staff = result.ok || result.problem.status !== 404;
  return (
    <div className="min-h-svh bg-background">
      <OfflineBanner />
      <header className="border-b bg-card">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
          <span className="flex items-center gap-3">
            <BrandLogo />
            <span className="font-heading font-semibold">Platform console</span>
          </span>
          <span className="flex items-center gap-2">
            <Badge variant="outline">Scope awaiting client confirmation</Badge>
            <form noValidate action={platformSignOutAction}>
              <Button type="submit" variant="outline" size="sm">
                <LogOutIcon aria-hidden />
                Log out
              </Button>
            </form>
          </span>
        </div>
        {staff ? (
          <div className="mx-auto w-full max-w-7xl px-4 md:px-8">
            <NavTabs label="Platform sections" tabs={tabs} active={active} scroll />
          </div>
        ) : null}
      </header>
      <main id="main" className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 md:px-8">
        <PageHeader title={title} description={description} breadcrumbs={breadcrumbs} />
        <PageState result={result}>{children}</PageState>
      </main>
    </div>
  );
}
