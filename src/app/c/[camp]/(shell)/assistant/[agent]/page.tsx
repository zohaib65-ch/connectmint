import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getAgentChat } from "@/features/ai/api";
import { AgentChat } from "@/features/ai/components/AgentChat";
import { AiRetryError } from "@/features/ai/components/AiStates";
import { agentSlugs, type AgentSlug } from "@/lib/api/domains/ai/types";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Connect AI" };

/** AI-02 Agent chat. `?c=` is a conversation id only; another person's or camp's id shows the neutral denial. */
export default async function AgentChatPage({
  params,
  searchParams,
}: {
  params: Promise<{ camp: string; agent: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { agent } = await params;
  const { c } = await searchParams;
  if (!agentSlugs.includes(agent as AgentSlug)) notFound();
  const slug = agent as AgentSlug;
  const conversationId = c && /^[\w-]{1,120}$/.test(c) ? c : null;
  return (
    <SectionGate params={params} section="assistant">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const back = [{ label: "Connect AI", href: `${base}/assistant` }];
        const r = await getAgentChat(ctx.camp.campId, slug, conversationId);
        if (!r.ok) {
          const header = <PageHeader title="Connect AI" breadcrumbs={back} />;
          if (r.problem.status === 423)
            return (
              <>
                {header}
                <PlanGate
                  feature="ai"
                  featureName="Connect AI"
                  features={ctx.camp.features}
                  isAdmin={can(ctx.access, "billing.manage")}
                  billingHref={`${base}/admin/billing/plans`}
                >
                  {null}
                </PlanGate>
              </>
            );
          if (r.problem.status === 403)
            return (
              <>
                {header}
                <PermissionDenied reason={r.problem.detail} backHref={`${base}/assistant`} backLabel="Back to Connect AI" />
              </>
            );
          if (r.problem.status === 404)
            return (
              <>
                {header}
                <PermissionDenied variant="tenant" backHref={`${base}/assistant`} backLabel="Back to Connect AI" />
              </>
            );
          return (
            <>
              {header}
              <AiRetryError title="We couldn't load this conversation" requestId={r.problem.requestId} />
            </>
          );
        }
        const { agent: meta } = r.data;
        const admin = can(ctx.access, "admin.access");
        const canTranscribe =
          meta.supportsTranscription &&
          (admin ||
            ctx.access.roles.some((x) => x.role === "committee_chair") ||
            ctx.access.permissions.some((p) => p.key === "committee.manage"));
        return (
          <>
            <PageHeader title={meta.name} description={meta.description} breadcrumbs={[...back, { label: meta.name }]} />
            <AgentChat
              key={conversationId ?? "new"}
              ctx={{
                campId: ctx.camp.campId,
                campName: ctx.camp.name,
                base,
                timeZone: ctx.camp.timeZone,
                locale: ctx.camp.locale,
                isAdmin: can(ctx.access, "billing.manage"),
                canTranscribe,
              }}
              agent={meta}
              history={r.data.history}
              messages={r.data.messages}
              nextCursor={r.data.nextCursor}
              conversationId={conversationId}
            />
          </>
        );
      }}
    </SectionGate>
  );
}
