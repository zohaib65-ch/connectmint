import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { PlanGate } from "@/components/shared/gating/PlanGate";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getAssistantHome } from "@/features/ai/api";
import { AiRetryError } from "@/features/ai/components/AiStates";
import { AssistantHome } from "@/features/ai/components/AssistantHome";
import { can } from "@/lib/permissions/access";

export const metadata: Metadata = { title: "Connect AI" };

/** AI-01 Assistant home. Premium only (SectionGate shows PlanGate); agents are filtered by role on the server. */
export default function AssistantPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <SectionGate params={params} section="assistant">
      {async (ctx) => {
        const base = `/c/${ctx.camp.slug}`;
        const header = (
          <PageHeader
            title="Connect AI"
            description={`Ask about your camp. Connect AI answers from ${ctx.camp.name}'s published content and what you're allowed to see, and asks before it does anything for you.`}
          />
        );
        const r = await getAssistantHome(ctx.camp.campId);
        if (!r.ok) {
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
          if (r.problem.status === 403 || r.problem.status === 404)
            return (
              <>
                {header}
                <PermissionDenied variant="tenant" />
              </>
            );
          return (
            <>
              {header}
              <AiRetryError title="We couldn't load Connect AI agents" requestId={r.problem.requestId} />
            </>
          );
        }
        return (
          <>
            {header}
            <AssistantHome base={base} timeZone={ctx.camp.timeZone} agents={r.data.agents} recent={r.data.recent} usage={r.data.usage} />
          </>
        );
      }}
    </SectionGate>
  );
}
