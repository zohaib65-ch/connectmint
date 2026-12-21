import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { getClients, getInvoices, getServices } from "@/features/businesses/api";
import { FinanceNav, NewInvoiceButton } from "@/features/businesses/components/MoneyScreens";
import { can } from "@/features/businesses/labels";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { FinanceScreen } from "@/features/businesses/components/FinanceScreens";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Finance" };

const STATUSES = ["unpaid", "overdue", "partially_paid", "paid", "draft", "void"];

/** Client invoices: outstanding, overdue, partly paid and paid; each opens its detail page. Business Team and up. */
export default function BusinessFinancePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ status?: string }> }) {
  return (
    <BusinessGate params={params} title="Finance" permission="finance.view" module="invoicing">
      {async ({ business, base, location }) => {
        const manage = can(business, "finance.manage");
        const [sp, invoices, clients, services] = await Promise.all([searchParams, getInvoices(business.id, location), manage ? getClients(business.id, location) : null, manage ? getServices(business.id) : null]);
        const today = localDateInZone(new Date(), business.timeZone);
        if (!invoices.ok) return <BusinessProblem base={base} problem={invoices.problem} title="Finance" business={business} />;
        return (
          <div>
            <PageHeader title="Finance" description="What clients owe you and what they've paid." />
            <FinanceNav business={business} active="invoices" />
            <FinanceScreen business={business} base={base} invoices={invoices.data} today={today} action={manage ? <NewInvoiceButton business={business} clients={clients && clients.ok ? clients.data : []} services={services && services.ok ? services.data : []} today={today} /> : null} initialStatus={STATUSES.includes(sp.status ?? "") ? sp.status : undefined} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
