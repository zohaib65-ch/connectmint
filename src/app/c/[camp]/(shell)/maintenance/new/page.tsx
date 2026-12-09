import { WrenchIcon } from "lucide-react";
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getNewRequestOptions } from "@/features/maintenance/api";
import { MaintenanceGate } from "@/features/maintenance/components/MaintenanceGate";
import { NewRequestForm } from "@/features/maintenance/components/NewRequestForm";
import { getEmergencyContacts } from "@/features/guide/api";

export const metadata: Metadata = { title: "New maintenance request" };

const DENIED = "Only residents and household staff can send maintenance requests.";

/** MNT-02 New request (RES, HHA, STF on behalf of a household). */
export default function NewRequestPage({ params }: { params: Promise<{ camp: string }> }) {
  return (
    <MaintenanceGate params={params} title="New maintenance request" allowed={(c) => c.isResident || c.isStaff} deniedReason={DENIED}>
      {async (ctx) => {
        const isStaff = ctx.isStaff && !ctx.isResident;
        const back = isStaff
          ? { label: "My work", href: `${ctx.base}/staff` }
          : { label: "Maintenance requests", href: `${ctx.base}/maintenance` };
        const [res, contacts] = await Promise.all([getNewRequestOptions(ctx.camp.campId, isStaff), getEmergencyContacts(ctx.camp.campId)]);
        const header = <PageHeader title="New maintenance request" breadcrumbs={[back, { label: "New request" }]} />;
        if (!res.ok) {
          return (
            <>
              {header}
              {res.problem.status === 403 ? (
                <PermissionDenied reason={DENIED} backHref={`${ctx.base}/home`} backLabel="Go to Home" />
              ) : (
                <ErrorState description="We couldn't load the request form. Try again in a moment." requestId={res.problem.requestId} />
              )}
            </>
          );
        }
        const { categories, locations, households } = res.data;
        return (
          <>
            <OfflineBanner />
            <div className="w-full">{header}</div>
            {categories.length === 0 ? (
              <EmptyState
                icon={WrenchIcon}
                title="Maintenance categories aren't set up yet"
                description="Your camp admin needs to add them before requests can be sent."
                action={
                  <ButtonLink href={`${ctx.base}/messages`} variant="outline" className="h-11">
                    Message the camp office
                  </ButtonLink>
                }
              />
            ) : isStaff && households.length === 0 ? (
              <EmptyState
                icon={WrenchIcon}
                title="You aren't linked to a household yet"
                description="Ask the household that employs you to add you."
              />
            ) : (
              <NewRequestForm
                campId={ctx.camp.campId}
                base={ctx.base}
                isStaff={isStaff}
                houseNumber={isStaff ? undefined : ctx.camp.household?.houseNumber}
                categories={categories}
                locations={locations}
                households={households}
                emergencyContacts={contacts}
              />
            )}
          </>
        );
      }}
    </MaintenanceGate>
  );
}
