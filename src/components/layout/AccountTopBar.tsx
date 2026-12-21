import Link from "next/link";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { mock } from "@/lib/api";
import { cn } from "@/lib/utils";

const links = [
  { key: "businesses", label: "Businesses", href: "/business" },
  { key: "households", label: "Households", href: "/homeconnect" },
  { key: "communities", label: "Communities", href: "/communities" },
] as const;

/** Top bar for the signed-in, camp-less pages: your businesses, your households and your communities. */
export function AccountTopBar({ active, user }: { active: (typeof links)[number]["key"]; user: { name: string; email: string } | null }) {
  const initials = user?.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") ?? "";
  return (
    <header className="sticky top-0 z-30 border-b bg-card">
      <div className="mx-auto flex h-16 w-full max-w-5xl items-center gap-2 px-3 sm:gap-3 sm:px-4 md:px-8">
        <Link href={links.find((l) => l.key === active)!.href} className="shrink-0" aria-label="Home">
          <BrandLogo variant="icon" className="md:hidden" />
          <BrandLogo className="hidden h-9 md:block" />
        </Link>
        <nav aria-label="Main" className="ml-auto flex min-w-0 items-center gap-0.5 overflow-x-auto text-sm sm:gap-1">
          {links.map((l) => (
            <Link
              key={l.key}
              href={l.href}
              aria-current={l.key === active ? "page" : undefined}
              className={cn(
                "inline-flex min-h-11 shrink-0 items-center rounded-control px-2 sm:px-3",
                l.key === active ? "bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        {user ? <AccountMenu initials={initials} name={user.name} email={user.email} accountHref={links.find((l) => l.key === active)!.href} currentEmail={user.email} demoAccounts={mock?.demoAccounts() ?? null} /> : null}
      </div>
    </header>
  );
}
