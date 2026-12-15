import Link from "next/link";
import { redirect } from "next/navigation";
import { BriefcaseIcon, ChevronRightIcon, HousePlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { HcRetryError } from "@/features/home-connect/components/HcClient";
import { AccountTopBar } from "@/components/layout/AccountTopBar";
import { api } from "@/lib/api";
import { getSession } from "@/lib/auth/session";
import { getMyHouseholds, getStaffWorkplaces } from "../api";
import { planLabel } from "../labels";
import { RoleBadge } from "./HouseholdBits";

export async function HouseholdHub() {
  const session = await getSession();
  if (!session.token) redirect("/login?next=/homeconnect");
  const [r, me, work] = await Promise.all([getMyHouseholds(), api.me(session).catch(() => null), getStaffWorkplaces()]);
  const workplaces = work.ok ? work.data.filter((w) => w.status !== "ended") : [];
  if ((!r.ok && r.problem.status === 401) || !me) redirect("/login?next=/homeconnect");
  return (
    <>
      <AccountTopBar active="households" user={me} />
      <main id="main" className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 md:px-8 lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl lg:text-[28px]">Your households</h1>
          <p className="text-muted-foreground">HomeConnect for your home, your family and the people who work for you.</p>
        </div>
        <ButtonLink href="/homeconnect/new">
          <HousePlusIcon aria-hidden />
          Create a household
        </ButtonLink>
      </div>
      {workplaces.length ? (
        <section aria-labelledby="hub-work" className="space-y-3">
          <h2 id="hub-work" className="text-lg font-semibold">Your work</h2>
          <ItemGroup className="rounded-card border bg-card">
            {workplaces.map((w) => (
              <Item key={w.householdId} render={<Link href={`/homeconnect/work/${w.slug}`} />} className="min-h-16">
                <ItemContent>
                  <ItemTitle>
                    <BriefcaseIcon aria-hidden className="size-4 text-brand" />
                    {w.name}
                  </ItemTitle>
                  <ItemDescription>Staff workspace{w.status === "on_leave" ? " · On leave" : ""}</ItemDescription>
                </ItemContent>
                <ItemActions>
                  <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </section>
      ) : null}
      {!r.ok ? (
        <HcRetryError title="We couldn’t load your households" description="Check your connection and try again." requestId={r.problem.requestId} />
      ) : r.data.length === 0 ? (
        <EmptyState
          icon={HousePlusIcon}
          title="Your households show here"
          description="You don't need a camp to use HomeConnect. Create your household, add your family and invite your staff."
          action={<ButtonLink href="/homeconnect/new">Create a household</ButtonLink>}
        />
      ) : (
        <ItemGroup className="rounded-card border bg-card">
          {r.data.map((h) => (
            <Item key={h.id} render={<Link href={`/homeconnect/${h.slug}`} />} className="min-h-16">
              <ItemContent>
                <ItemTitle>{h.name}</ItemTitle>
                <ItemDescription>
                  {planLabel[h.plan]}
                  {h.camp ? ` · ${h.camp.name}, House ${h.camp.houseNumber}` : " · Standalone"}
                  {h.status === "trialing" ? " · Trial" : ""}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                <RoleBadge role={h.role} />
                <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
      </main>
    </>
  );
}
