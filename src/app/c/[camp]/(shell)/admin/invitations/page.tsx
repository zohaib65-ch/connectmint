import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { InvitationsScreen } from "@/features/admin/components/InvitationsScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, type Search } from "@/features/admin/params";

export const metadata: Metadata = { title: "Invitations and codes" };

/** ADM-03: invite links (admins and coordinators with members.manage) and enrollment codes (admins). */
export default async function InvitationsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Invitations and codes", description: "Invite people by email, or let households join with a code." };
  const gate = await adminGate(params, head, "members.manage");
  if (!gate.ok) return gate.node;
  const { camp, base, isAdmin } = gate.ctx;
  const sp = await searchParams;
  const query = { status: pick(sp.status, ["pending", "accepted", "expired", "revoked"] as const), tab: pick(sp.tab, ["codes"] as const) };
  const result = await loadAll({
    invitations: load("invitations", camp.campId, { status: query.status, page: pageOf(sp.page) }),
    roles: load("assignableRoles", camp.campId),
    codes: isAdmin ? load("enrollmentCodes", camp.campId) : Promise.resolve({ ok: true as const, data: null }),
  });
  return (
    <>
      <AdminHeader base={base} {...head} />
      <PageState result={result}>
        {(d) => <InvitationsScreen campId={camp.campId} base={base} timeZone={camp.timeZone} invitations={d.invitations} codes={d.codes} roles={d.roles} isAdmin={isAdmin} query={query} />}
      </PageState>
    </>
  );
}
