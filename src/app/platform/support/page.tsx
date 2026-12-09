import type { Metadata } from "next";
import { load } from "@/features/admin/api";
import { pageOf, pick, text, type Search } from "@/features/admin/params";
import { PlatformFrame, requireSession } from "@/features/platform/shell";
import { one } from "@/features/admin/params";
import { SupportView } from "@/features/platform/components/PlatformViews";

export const metadata: Metadata = { title: "Support" };

/** PLT-06: support tickets. */
export default async function SupportPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireSession("/platform/support");
  const sp = await searchParams;
  const query = { q: text(sp.q), status: pick(sp.status, ["open", "pending", "resolved"] as const) };
  const result = await load("supportTickets", { ...query, page: pageOf(sp.page) });
  return (
    <PlatformFrame active="support" title="Support" description="Tickets from camp admins." result={result}>
      {(d) => <SupportView data={d} query={query} openId={one(sp.ticket) || undefined} />}
    </PlatformFrame>
  );
}
