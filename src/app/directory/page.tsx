import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { getDirectory } from "@/features/businesses/api";
import { DirectoryScreen } from "@/features/businesses/components/DirectoryScreens";

export const metadata: Metadata = { title: "Business directory" };

const clean = (s: string | undefined) => (s ? s.slice(0, 80) : undefined);

/** Public, searchable list of businesses on CollabMint (`?q=&service=&area=`). */
export default async function DirectoryPage({ searchParams }: { searchParams: Promise<{ q?: string; service?: string; area?: string }> }) {
  const sp = await searchParams;
  const query = { q: clean(sp.q), service: clean(sp.service), area: clean(sp.area) };
  const r = await getDirectory(query);
  return (
    <div className="space-y-6">
      <PageHeader title="Find a local business" description="Cleaners, clinics, maintenance and more, run on CollabMint." />
      {r.ok ? <DirectoryScreen data={r.data} query={query} /> : <ErrorState title="We couldn't load the directory" description="Try again in a moment." />}
    </div>
  );
}
