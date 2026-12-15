import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { HcRetryError } from "@/features/home-connect/components/HcClient";
import { getHousehold, getHouseholdMembers, getHouseholdStaff, getProperties } from "@/features/households/api";
import { NOT_YOURS } from "@/features/households/components/HouseholdGate";
import { HouseholdOnboarding } from "@/features/households/components/HouseholdOnboarding";
import { ONBOARDING_STEPS, type OnboardingStep } from "@/features/households/labels";

export const metadata: Metadata = { title: "Create a household" };

/** M3 household onboarding. `?id=` resumes a household created in step 1; `?step=` picks the step. */
export default async function NewHouseholdPage({ searchParams }: { searchParams: Promise<{ id?: string; step?: string }> }) {
  const sp = await searchParams;
  const step = (ONBOARDING_STEPS.some((s) => s.id === sp.step) ? sp.step : "household") as OnboardingStep;
  if (!sp.id) return <HouseholdOnboarding step="household" data={null} />;
  const [h, members, properties, staff] = await Promise.all([getHousehold(sp.id), getHouseholdMembers(sp.id), getProperties(sp.id), getHouseholdStaff(sp.id)]);
  if (!h.ok && h.problem.status === 401) redirect(`/login?next=${encodeURIComponent(`/homeconnect/new?id=${sp.id}`)}`);
  if (!h.ok && h.problem.status === 404) return <main id="main" className="p-4 md:p-8"><PermissionDenied reason={NOT_YOURS} backHref="/homeconnect" backLabel="Go to my households" /></main>;
  if (!h.ok || !members.ok || !properties.ok || !staff.ok) {
    return (
      <main id="main" className="p-4 md:p-8">
        <HcRetryError title="We couldn’t load your household" description="Check your connection and try again. What you saved is kept." />
      </main>
    );
  }
  if (h.data.viewer.role !== "owner") redirect(`/homeconnect/${h.data.slug}`);
  return <HouseholdOnboarding step={step === "household" ? "family" : step} data={{ household: h.data, members: members.data, properties: properties.data, staff: staff.data }} />;
}
