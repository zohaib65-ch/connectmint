import type { Metadata } from "next";
import { PageState } from "@/components/shared/states/PageState";
import { load, loadAll } from "@/features/admin/api";
import { UsersScreen } from "@/features/admin/components/UsersScreen";
import { AdminHeader, adminGate } from "@/features/admin/gate";
import { pageOf, pick, text, type Search } from "@/features/admin/params";
import { ButtonLink } from "@/components/shared/ButtonLink";

export const metadata: Metadata = { title: "Users and roles" };

/** ADM-02: users, multi-role assignment, suspension. */
export default async function UsersPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  const head = { title: "Users and roles", description: "Everyone in the camp, their roles and when they were last active." };
  const gate = await adminGate(params, head, "members.manage");
  if (!gate.ok) return gate.node;
  const { camp, base } = gate.ctx;
  const sp = await searchParams;
  const query = {
    q: text(sp.q),
    role: text(sp.role),
    status: pick(sp.status, ["active", "suspended", "pending_verification"] as const),
    sort: pick(sp.sort, ["name", "-name", "-lastActiveAt"] as const),
  };
  const result = await loadAll({ users: load("adminUsers", camp.campId, { ...query, page: pageOf(sp.page) }), roles: load("assignableRoles", camp.campId) });
  return (
    <>
      <AdminHeader base={base} {...head} actions={<ButtonLink href={`${base}/admin/invitations`}>Invite people</ButtonLink>} />
      <PageState result={result}>{(d) => <UsersScreen campId={camp.campId} base={base} timeZone={camp.timeZone} data={d.users} roles={d.roles} query={query} />}</PageState>
    </>
  );
}
