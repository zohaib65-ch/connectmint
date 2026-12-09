import { Suspense, type ReactNode } from "react";
import { AccountNav } from "@/features/account/components/AccountNav";
import { AccountProfileHeader } from "@/features/account/components/ProfileHeaderCard";
import { accountNavItems } from "@/features/account/components/nav-items";
import { resolveCamp } from "@/lib/tenant/resolve";

async function DesktopHeader({ params }: { params: Promise<{ camp: string }> }) {
  const { camp } = await params;
  return <AccountProfileHeader slug={camp} />;
}

async function DesktopNav({ params }: { params: Promise<{ camp: string }> }) {
  const { camp: slug } = await params;
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return null;
  const { camp, access } = resolution.ctx;
  return <AccountNav items={accountNavItems(`/c/${camp.slug}`, access)} />;
}

/** My Account: vertical page list (240px) beside the content on desktop; on mobile ACC-01 is the hub. */
export default function AccountLayout({ children, params }: { children: ReactNode; params: Promise<{ camp: string }> }) {
  return (
    <>
      <div className="hidden lg:block">
        <Suspense fallback={null}>
          <DesktopHeader params={params} />
        </Suspense>
      </div>
      <div className="lg:grid lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
        <aside className="hidden lg:block">
          <Suspense fallback={null}>
            <DesktopNav params={params} />
          </Suspense>
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
