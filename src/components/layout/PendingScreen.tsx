import { ConstructionIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { sectionById, type SectionId } from "@/lib/permissions/sections";
import { PageHeader } from "./PageHeader";

/** Honest placeholder for a section whose screens are scheduled for Phase 3. No sample content. */
export function PendingScreen({ section: id, base }: { section: SectionId; base: string }) {
  const section = sectionById(id);
  return (
    <>
      <PageHeader title={section.title} description={section.description} />
      <EmptyState
        icon={ConstructionIcon}
        title={`${section.title} isn't available yet`}
        description={`This part of ConnectMint is still being built, so there's nothing to show here yet. Screens: ${section.screens.join(", ")}.`}
        action={
          <ButtonLink href={`${base}/home`} variant="outline">
            Go to Home
          </ButtonLink>
        }
      />
    </>
  );
}
