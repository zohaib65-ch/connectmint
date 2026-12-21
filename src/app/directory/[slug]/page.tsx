import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { getDirectoryListing } from "@/features/businesses/api";
import { DirectoryDetail } from "@/features/businesses/components/DirectoryScreens";

export const metadata: Metadata = { title: "Business" };

/** One public listing. Unlisted or unknown businesses are a plain 404. */
export default async function DirectoryListingPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const r = await getDirectoryListing(slug);
  if (!r.ok && r.problem.status === 404) notFound();
  if (!r.ok) return <ErrorState title="We couldn't load this business" description="Try again in a moment." />;
  return (
    <div className="space-y-6">
      <PageHeader title={r.data.name} description={`${r.data.industry} · ${r.data.city}`} breadcrumbs={[{ label: "Directory", href: "/directory" }]} />
      <DirectoryDetail listing={r.data} />
    </div>
  );
}
