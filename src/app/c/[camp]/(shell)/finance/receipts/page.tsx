import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import type { ReceiptQuery, ReceiptStatus } from "@/lib/api/domains/finance/types";
import { localDateInZone } from "@/lib/format/date";
import { getAudit, getReceipt, getReceipts, getRequestForm, PAGE_SIZE } from "@/features/finance/api";
import { CFinanceGate, CProblem } from "@/features/finance/components/CGate";
import {
  ReceiptDetailDialog,
  ReceiptHeaderActions,
  ReceiptList,
  ReceiptTabs,
  type ReceiptTab,
} from "@/features/finance/components/receipts/ReceiptCenter";

export const metadata: Metadata = { title: "Receipts" };

const DENIED =
  "You don't have access to receipts. Receipts are open to finance officers, camp admins and people who submit requests.";
const STATUSES: ReceiptStatus[] = ["needs_review", "reviewed", "rejected"];
type Search = Promise<{ tab?: string; status?: string; q?: string; page?: string; receipt?: string }>;

/** FIN-05 Receipt center. */
export default function ReceiptsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <CFinanceGate params={params}>
      {async (ctx) => {
        const sp = await searchParams;
        const fullTabs: ReceiptTab[] = ["needs_review", "unlinked", "duplicates", "all"];
        const tab: ReceiptTab = ctx.full ? (fullTabs.includes(sp.tab as ReceiptTab) ? (sp.tab as ReceiptTab) : "needs_review") : "mine";
        const status = STATUSES.includes(sp.status as ReceiptStatus) ? (sp.status as ReceiptStatus) : undefined;
        const q = sp.q?.trim() || undefined;
        const page = Math.max(1, Math.trunc(Number(sp.page)) || 1);
        const query: ReceiptQuery = {
          ...(tab === "needs_review" ? { status: "needs_review" as const } : {}),
          ...(tab === "unlinked" ? { linked: false } : {}),
          ...(tab === "duplicates" ? { duplicate: true } : {}),
          ...(tab === "mine" ? { mine: true } : {}),
          ...(status ? { status } : {}),
          ...(q ? { q } : {}),
          cursor: page > 1 ? String((page - 1) * PAGE_SIZE) : null,
        };
        const [list, form, receipt, audit] = await Promise.all([
          getReceipts(ctx.campId, query),
          getRequestForm(ctx.campId),
          sp.receipt ? getReceipt(ctx.campId, sp.receipt) : Promise.resolve(null),
          sp.receipt && ctx.full ? getAudit(ctx.campId, { entityType: "receipt", entityId: sp.receipt, limit: 50 }) : Promise.resolve(null),
        ]);
        if (!list.ok) return <CProblem ctx={ctx} title="Receipts" problem={list.problem} denied={DENIED} error="We couldn't load receipts. Try again." />;
        const settings = form.ok ? form.data.settings : null;
        const limits = form.ok ? form.data.limits : null;
        const view = {
          campId: ctx.campId,
          base: ctx.base,
          meId: ctx.meId,
          full: ctx.full,
          timeZone: ctx.timeZone,
          canUpload: ctx.full || Boolean(limits?.canRequest),
          prohibitSelfApproval: limits?.prohibitSelfApproval ?? settings?.policy.prohibitSelfApproval ?? false,
          currencies: settings?.enabledCurrencies ?? [],
          baseCurrency: settings?.baseCurrency ?? "AED",
          today: localDateInZone(new Date(), ctx.timeZone),
        };
        const detail = receipt
          ? receipt.ok
            ? { ok: true as const, receipt: receipt.data, audit: audit?.ok ? audit.data.items : [] }
            : { ok: false as const, problem: receipt.problem }
          : null;
        return (
          <div className="w-full">
            <OfflineBanner />
            <PageHeader
              title="Receipts"
              description="Upload, review and link receipts, and catch duplicates."
              actions={<ReceiptHeaderActions ctx={view} />}
            />
            <div className="flex flex-col gap-4">
              <ReceiptTabs ctx={view} tab={tab} />
              <ReceiptList
                ctx={view}
                tab={tab}
                rows={list.data.items}
                total={list.data.total}
                page={page}
                pageSize={PAGE_SIZE}
                filtered={Boolean(status || q)}
              />
            </div>
            <ReceiptDetailDialog ctx={view} detail={detail} />
          </div>
        );
      }}
    </CFinanceGate>
  );
}
