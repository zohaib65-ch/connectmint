import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { getRequestDetail } from "@/features/finance/api";
import { BAutoRefresh, BOffline } from "@/features/finance/components/BClient";
import { BFinanceGate, BProblem } from "@/features/finance/components/BGate";
import { RequestDetail } from "@/features/finance/components/requests/RequestDetail";
import { requestStatusBadge } from "@/features/finance/labels";

export const metadata: Metadata = { title: "Finance request" };

type Params = Promise<{ camp: string; requestId: string }>;

/** FIN-03 Request / reimbursement detail and decision. The API's allowedActions decide every control. */
export default function FinanceRequestPage({ params }: { params: Params }) {
  return (
    <BFinanceGate params={params}>
      {async (ctx) => {
        const { requestId } = await params;
        const res = await getRequestDetail(ctx.campId, requestId);
        const crumbs = [
          { label: "Finance", href: `${ctx.base}/finance` },
          { label: "Approvals", href: `${ctx.base}/finance/approvals` },
        ];
        if (!res.ok)
          return (
            <BProblem
              ctx={ctx}
              problem={res.problem}
              title="Finance request"
              breadcrumbs={[...crumbs, { label: "Request" }]}
              denied="You don't have access to this request."
              errorTitle="We couldn't load this request"
              errorDescription="Try again, or go back to the approval queue."
              backHref={`${ctx.base}/finance`}
              backLabel="Go to Finance"
            />
          );
        const { request, comments, commentsCursor, audit } = res.data;
        return (
          <div className="w-full">
            <BOffline message="You're offline. Requests need a connection so decisions use current figures. Reconnect to continue." />
            <BAutoRefresh />
            <PageHeader
              title={request.title}
              description={request.reference}
              breadcrumbs={[...crumbs, { label: request.reference }]}
              actions={<StatusBadge {...requestStatusBadge[request.status]} />}
            />
            <RequestDetail
              campId={ctx.campId}
              base={ctx.base}
              timeZone={ctx.timeZone}
              meId={ctx.me.id}
              full={ctx.full}
              request={request}
              comments={comments}
              commentsCursor={commentsCursor}
              audit={audit}
            />
          </div>
        );
      }}
    </BFinanceGate>
  );
}
