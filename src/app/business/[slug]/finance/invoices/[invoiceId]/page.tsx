import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { BusinessGate, BusinessProblem } from "@/features/businesses/components/BusinessGate";
import { localDateInZone } from "@/lib/format/date";
import { getInvoice } from "@/features/businesses/api";
import { FinanceNav, InvoiceDetail } from "@/features/businesses/components/MoneyScreens";

export const metadata: Metadata = { title: "Invoice" };

/** One invoice: send, record part or full payments, void with a reason. */
export default function Page({ params }: { params: Promise<{ slug: string, invoiceId: string }> }) {
  return (
    <BusinessGate params={params} title="Invoice" permission="finance.view" module="invoicing">
      {async ({ business, base }) => {
        const today = localDateInZone(new Date(), business.timeZone);
        const { invoiceId } = await params;
        const i = await getInvoice(business.id, invoiceId);
        if (!i.ok) return <BusinessProblem base={base} problem={i.problem} title="Invoice" business={business} />;
        return (
          <div>
            <PageHeader title={`${i.data.number} · ${i.data.clientName}`} description="Lines, payments and history." />
            <FinanceNav business={business} active="invoices" />
            <InvoiceDetail business={business} invoice={i.data} today={today} />
          </div>
        );
      }}
    </BusinessGate>
  );
}
