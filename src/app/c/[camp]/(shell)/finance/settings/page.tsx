import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { getCommitteeDirectory } from "@/features/committees/api";
import { getFinanceSettings } from "@/features/finance/api";
import { OnlineGuard } from "@/features/finance/components/dashboard/common";
import { FinanceGate } from "@/features/finance/components/dashboard/FinanceGate";
import { ProblemState } from "@/features/finance/components/dashboard/ProblemState";
import { CurrenciesPanel, RatesPanel } from "@/features/finance/components/settings/CurrenciesAndRates";
import { RulesPanel } from "@/features/finance/components/settings/Rules";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Finance settings" };

const DENIED = "Only finance officers and camp admins can change finance settings.";
const TABS = [
  { id: "currencies", label: "Currencies" },
  { id: "rates", label: "Exchange rates" },
  { id: "rules", label: "Approval rules" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** FIN-12 Currencies, exchange rates, approval rules (FIN, ADM). */
export default function FinanceSettingsPage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <FinanceGate params={params} title="Finance settings" allowed={(c) => c.isFull} deniedReason={DENIED}>
      {async (ctx) => {
        const sp = await searchParams;
        const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "currencies";
        const [res, committeesRes] = await Promise.all([
          getFinanceSettings(ctx.campId),
          tab === "rules" ? getCommitteeDirectory(ctx.campId, { limit: 100 }) : Promise.resolve(null),
        ]);
        const header = <PageHeader title="Finance settings" description="Currencies, exchange rates, approval rules and the self-approval policy." />;
        if (!res.ok)
          return (
            <>
              {header}
              <ProblemState ctx={ctx} problem={res.problem} denied={DENIED} error="We couldn't load finance settings. Try again." />
            </>
          );
        const { settings, rates, rules, gaps } = res.data;
        const committees = committeesRes?.ok ? committeesRes.data.items.map((c) => ({ id: c.id, name: c.name })) : [];
        return (
          <>
            <OfflineBanner />
            {header}
            <OnlineGuard message="Connect to change finance settings.">
              <div className="flex flex-col gap-4">
                <NavTabs
                  label="Finance settings"
                  active={tab}
                  tabs={TABS.map((t) => ({ id: t.id, label: t.label, href: `${ctx.base}/finance/settings?tab=${t.id}` }))}
                />
                {tab === "currencies" ? (
                  <CurrenciesPanel key={settings.version} campId={ctx.campId} settings={settings} />
                ) : tab === "rates" ? (
                  <RatesPanel campId={ctx.campId} settings={settings} rates={rates} timeZone={ctx.timeZone} today={localDateInZone(new Date(), ctx.timeZone)} />
                ) : (
                  <RulesPanel key={settings.version} campId={ctx.campId} settings={settings} rules={rules} gaps={gaps} committees={committees} />
                )}
              </div>
            </OnlineGuard>
          </>
        );
      }}
    </FinanceGate>
  );
}
