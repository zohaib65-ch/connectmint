import { BuildingIcon } from "lucide-react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { api, ApiError } from "@/lib/api";
import { getSession, LAST_CAMP_COOKIE } from "@/lib/auth/session";
import { roleLabels } from "@/lib/permissions/keys";
import { verifyPath } from "../lib/next";
import { MembershipList, type MembershipRow } from "./MembershipList";
import { RetryError } from "./RetryError";
import { SignOutButton } from "./SignOutButton";

const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

const linkClass = "inline-flex min-h-11 items-center text-[var(--spruce)] underline underline-offset-4";

/** AUTH-08: only the signed-in user's own memberships, last opened first, then by name. */
export async function CommunityList() {
  const session = await getSession();
  if (!session.token) redirect("/login?next=/communities");
  let data;
  try {
    const [me, memberships] = await Promise.all([api.me(session), api.memberships(session)]);
    data = { me, memberships };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) redirect("/login?next=/communities");
    const requestId = e instanceof ApiError ? e.problem.requestId : undefined;
    return (
      <RetryError title="We couldn't load your communities" description="Check your connection and try again." requestId={requestId} />
    );
  }
  const { me, memberships } = data;
  if (!me.verified) redirect(verifyPath("/communities"));
  const last = (await cookies()).get(LAST_CAMP_COOKIE)?.value;

  const rows: MembershipRow[] = [
    ...memberships.map((m) => ({
      campId: m.campId,
      slug: m.slug,
      name: m.name,
      initials: m.initials,
      brandColor: m.brandColor,
      logoUrl: m.logoUrl,
      roleLabels: m.roles.filter((r) => r !== "guardian" || m.roles.length === 1).map((r) => roleLabels[r]),
      status: m.membershipStatus === "pending_verification" ? ("pending_verification" as const) : m.status,
      current: m.membershipStatus === "active" && m.slug === last,
    })),
  ].sort((a, b) => Number(b.slug === last) - Number(a.slug === last) || a.name.localeCompare(b.name));

  const canSetUp = me.verified && rows.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <Avatar className="size-12">
            <AvatarFallback className="bg-secondary font-medium">{initials(me.name)}</AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-2xl lg:text-[28px]">Your communities</h1>
            <p className="text-muted-foreground">{me.name}</p>
          </div>
        </div>
        <SignOutButton />
      </div>
      {rows.length === 0 ? (
        <EmptyState
          icon={BuildingIcon}
          title="Your communities show here"
          description="You're not part of a community yet. Open the invitation email from your camp, or join with an enrollment code."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink href="/join">Join with a code</ButtonLink>
              {canSetUp ? (
                <ButtonLink href="/setup/organization" variant="outline">
                  Set up a camp
                </ButtonLink>
              ) : null}
            </div>
          }
        />
      ) : (
        <>
          <MembershipList rows={rows} />
          <Separator />
          <nav aria-label="More options" className="flex flex-wrap gap-x-6">
            <Link href="/join" className={linkClass}>
              Join with a code
            </Link>
          </nav>
        </>
      )}
    </div>
  );
}
