import type { Metadata } from "next";
import { load } from "@/features/admin/api";
import { pageOf, pick, text, type Search } from "@/features/admin/params";
import { PlatformFrame, requireSession } from "@/features/platform/shell";
import { InvoicesView } from "@/features/platform/components/PlatformViews";

export const metadata: Metadata = { title: "Invoices" };

/** PLT-05: every tenant invoice. */
export default async function PlatformInvoicesPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireSession("/platform/invoices");
  const sp = await searchParams;
  const query = { q: text(sp.q), status: pick(sp.status, ["paid", "open", "failed", "void"] as const) };
  const result = await load("platformInvoices", { ...query, page: pageOf(sp.page) });
  return (
    <PlatformFrame active="invoices" title="Invoices" description="Invoices across all tenants." result={result}>
      {(d) => <InvoicesView data={d} query={query} />}
    </PlatformFrame>
  );
}
