import { WalletIcon } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getEvents } from "@/features/events/api";
import { getFinanceContext, getRequestForm } from "@/features/finance/api";
import { BOffline } from "@/features/finance/components/BClient";
import { BFinanceGate, BProblem } from "@/features/finance/components/BGate";
import { RequestForm } from "@/features/finance/components/requests/RequestForm";

export const metadata: Metadata = { title: "New finance request" };

type Search = Promise<{ edit?: string; from?: string; type?: string }>;

/** FIN-04 New request or reimbursement; `?edit={requestId}` (or the spec's `?from=`) edits a draft or changes-requested request. */
export default function NewFinanceRequestPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Search }) {
  return (
    <BFinanceGate params={params}>
      {async (ctx) => {
        const sp = await searchParams;
        const editId = sp.edit ?? sp.from;
        const crumbs = [{ label: "Finance", href: `${ctx.base}/finance` }];
        const [form, fctx, events] = await Promise.all([
          getRequestForm(ctx.campId, editId),
          getFinanceContext(ctx.campId),
          getEvents(ctx.campId, { scope: "upcoming", limit: 100 }),
        ]);
        const title = editId ? "Edit request" : "New request";
        const res = form.ok && fctx.ok ? { ok: true as const, form: form.data, fctx: fctx.data } : null;
        if (!res) {
          const problem = !form.ok ? form.problem : !fctx.ok ? fctx.problem : null;
          return (
            <BProblem
              ctx={ctx}
              problem={problem!}
              title={title}
              breadcrumbs={[...crumbs, { label: title }]}
              denied={
                editId
                  ? "Only the person who submitted this request can edit it."
                  : "You can't create finance requests. Ask your committee chair or camp admin."
              }
              errorTitle="We couldn't load the request form"
              backHref={`${ctx.base}/finance`}
              backLabel="Go to Finance"
            />
          );
        }
        const { limits, settings, allocations, request } = res.form;
        const header = (
          <PageHeader
            title={request ? `Edit request ${request.reference}` : title}
            breadcrumbs={[...crumbs, { label: request?.reference ?? title }]}
          />
        );
        const canRequestKey = ctx.access.permissions.some((p) => p.key === "finance.request") || !!limits.spendingLimit;
        if (!canRequestKey && !request) {
          return (
            <>
              {header}
              <PermissionDenied
                reason="You can't create finance requests. Ask your committee chair or camp admin."
                backHref={`${ctx.base}/finance`}
                backLabel="Go to Finance"
              />
            </>
          );
        }
        if (request && (request.submittedBy.id !== ctx.me.id || !request.allowedActions.includes("edit"))) {
          return (
            <>
              {header}
              <PermissionDenied
                reason={
                  request.submittedBy.id !== ctx.me.id
                    ? "Only the person who submitted this request can edit it."
                    : "This request can't be edited any more."
                }
                backHref={`${ctx.base}/finance/requests/${request.id}`}
                backLabel="Back to the request"
              />
            </>
          );
        }
        if (limits.requestScopes.length === 0) {
          return (
            <>
              {header}
              <EmptyState
                icon={WalletIcon}
                title="You can't request funds yet"
                description="Requests are made for a committee you lead or a delegation with a spending limit. Ask your camp admin."
              />
            </>
          );
        }
        const years = res.fctx.fiscalYears;
        const open = years.find((y) => y.status === "open");
        const shown = open ?? years[0];
        const openAllocations = open ? allocations.filter((a) => a.fiscalYearId === open.id) : [];
        const currencies = [...new Set([settings.baseCurrency, ...settings.enabledCurrencies])];
        const eventOptions = events.ok
          ? events.data.items.map((e) => ({
              id: e.id,
              title: e.title,
              ...(e.hostedBy.type === "committee" && e.hostedBy.id ? { committeeId: e.hostedBy.id } : {}),
            }))
          : [];
        const presetType = sp.type === "reimbursement" || sp.type === "spending" ? sp.type : undefined;
        return (
          <div className="w-full">
            <BOffline message="You're offline. Connect to save or submit this request." />
            <PageHeader
              title={request ? `Edit request ${request.reference}` : title}
              description={request ? undefined : "Ask for approval before spending, or ask to be paid back."}
              breadcrumbs={[...crumbs, { label: request?.reference ?? title }]}
            />
            <RequestForm
              campId={ctx.campId}
              base={ctx.base}
              timeZone={ctx.timeZone}
              meName={ctx.me.name}
              limits={limits}
              baseCurrency={settings.baseCurrency}
              currencies={currencies}
              allocations={openAllocations}
              fiscalYearName={shown?.name ?? "This fiscal year"}
              yearClosed={!open}
              events={eventOptions}
              request={request}
              presetType={presetType}
            />
          </div>
        );
      }}
    </BFinanceGate>
  );
}
