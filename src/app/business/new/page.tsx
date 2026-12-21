import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { HcRetryError } from "@/features/home-connect/components/HcClient";
import { getBusiness, getMembers } from "@/features/businesses/api";
import { NOT_YOURS } from "@/features/businesses/components/BusinessGate";
import { BusinessOnboarding } from "@/features/businesses/components/BusinessOnboarding";
import { ONBOARDING_STEPS, type BusinessOnboardingStep } from "@/features/businesses/labels";

export const metadata: Metadata = { title: "Create a business" };

/** M4 business onboarding. `?id=` resumes a business created in step 1; `?step=` picks the step. Owner only. */
export default async function NewBusinessPage({ searchParams }: { searchParams: Promise<{ id?: string; step?: string }> }) {
  const sp = await searchParams;
  const step = (ONBOARDING_STEPS.some((s) => s.id === sp.step) ? sp.step : "business") as BusinessOnboardingStep;
  if (!sp.id) return <BusinessOnboarding step="business" data={null} />;
  const [b, members] = await Promise.all([getBusiness(sp.id), getMembers(sp.id, null)]);
  if (!b.ok && b.problem.status === 401) redirect(`/login?next=${encodeURIComponent(`/business/new?id=${sp.id}`)}`);
  if (!b.ok && b.problem.status === 404) return <main id="main" className="p-4 md:p-8"><PermissionDenied reason={NOT_YOURS} backHref="/business" backLabel="Go to my businesses" /></main>;
  if (!b.ok || !members.ok) {
    return (
      <main id="main" className="p-4 md:p-8">
        <HcRetryError title="We couldn't load your business" description="Check your connection and try again. What you saved is kept." />
      </main>
    );
  }
  if (b.data.viewer.role !== "owner") redirect(`/business/${b.data.slug}`);
  return <BusinessOnboarding step={step === "business" ? "team" : step} data={{ business: b.data, members: members.data }} />;
}
