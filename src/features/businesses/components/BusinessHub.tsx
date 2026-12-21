import Link from "next/link";
import { redirect } from "next/navigation";
import { BriefcaseBusinessIcon, ChevronRightIcon, HouseIcon, PlusIcon, UsersRoundIcon } from "lucide-react";
import { AccountTopBar } from "@/components/layout/AccountTopBar";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { HcRetryError } from "@/features/home-connect/components/HcClient";
import { api } from "@/lib/api";
import type { Workspace } from "@/lib/api/domains/businesses/types";
import { getSession } from "@/lib/auth/session";
import { getMyBusinesses, getMyWorkspaces } from "../api";
import { planLabel } from "../labels";
import { RoleBadge } from "./BusinessBits";

const otherKinds: { kind: Exclude<Workspace["kind"], "business">; label: string; icon: typeof HouseIcon }[] = [
  { kind: "household", label: "Households", icon: HouseIcon },
  { kind: "camp", label: "Communities", icon: UsersRoundIcon },
];

/** Every workspace for one identity. Businesses first, then households and camps; each opens with its own role. */
export async function BusinessHub() {
  const session = await getSession();
  if (!session.token) redirect("/login?next=/business");
  const [r, w, me] = await Promise.all([getMyBusinesses(), getMyWorkspaces(), api.me(session).catch(() => null)]);
  if ((!r.ok && r.problem.status === 401) || !me) redirect("/login?next=/business");
  const others = w.ok ? w.data.filter((x) => x.kind !== "business") : [];
  return (
    <>
      <AccountTopBar active="businesses" user={me} />
      <main id="main" className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 md:px-8 lg:py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl lg:text-[28px]">Your workspaces</h1>
            <p className="text-muted-foreground">Your business, team and operations, all connected. One sign-in for every workspace.</p>
          </div>
          <ButtonLink href="/business/new">
            <PlusIcon aria-hidden />
            Create a business
          </ButtonLink>
        </div>
        <section aria-labelledby="hub-biz" className="space-y-3">
          <h2 id="hub-biz" className="text-lg font-semibold">
            Businesses
          </h2>
          {!r.ok ? (
            <HcRetryError title="We couldn’t load your businesses" description="Check your connection and try again." requestId={r.problem.requestId} />
          ) : r.data.length === 0 ? (
            <EmptyState
              icon={BriefcaseBusinessIcon}
              title="Your businesses show here"
              description="You don't need a camp to use BusinessConnect. Create your business, add a location and invite your team."
              action={<ButtonLink href="/business/new">Create a business</ButtonLink>}
            />
          ) : (
            <ItemGroup className="rounded-card border bg-card">
              {r.data.map((b) => (
                <Item key={b.id} render={<Link href={`/business/${b.slug}`} />} className="min-h-16">
                  <ItemMedia variant="icon">
                    <BriefcaseBusinessIcon aria-hidden />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{b.name}</ItemTitle>
                    <ItemDescription>
                      {planLabel[b.plan]}
                      {b.status === "trialing" ? " · Trial" : ""} · {b.locations} {b.locations === 1 ? "location" : "locations"} · {b.industry}
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <RoleBadge role={b.role} />
                    <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          )}
        </section>
        {otherKinds.map((g) => {
          const items = others.filter((x) => x.kind === g.kind);
          if (!items.length) return null;
          return (
            <section key={g.kind} aria-labelledby={`hub-${g.kind}`} className="space-y-3">
              <h2 id={`hub-${g.kind}`} className="text-lg font-semibold">
                {g.label}
              </h2>
              <ItemGroup className="rounded-card border bg-card">
                {items.map((x) => (
                  <Item key={x.id} render={<Link href={x.href} />} className="min-h-16">
                    <ItemMedia variant="icon">
                      <g.icon aria-hidden />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{x.name}</ItemTitle>
                      <ItemDescription>{x.detail}</ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      <Badge variant="outline">{x.roleLabel}</Badge>
                      <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                    </ItemActions>
                  </Item>
                ))}
              </ItemGroup>
            </section>
          );
        })}
        {!w.ok ? <p className="text-sm text-muted-foreground">Your households and communities couldn’t load just now. They’re still there; refresh to try again.</p> : null}
      </main>
    </>
  );
}
