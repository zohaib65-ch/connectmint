import { MapIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { Button } from "@/components/ui/button";
import type { GuideMapSummary } from "@/lib/api/domains/guide/types";
import { formatLocalDate } from "../labels";

/** Link to MAP-01 with the published map's version date (business rule 5). */
export function GuideMapEntry({ map, base, headingLevel = 2 }: { map: GuideMapSummary; base: string; headingLevel?: 2 | 3 }) {
  return (
    <SectionCard title="Camp map" headingLevel={headingLevel}>
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <MapIcon aria-hidden className="size-4 shrink-0" />
          {map ? `Version of ${formatLocalDate(map.versionDate)}` : "Not published yet"}
        </p>
        {map ? (
          <ButtonLink href={`${base}/map`} variant="outline" className="h-11 w-full">
            Open map
          </ButtonLink>
        ) : (
          <>
            <Button variant="outline" className="h-11 w-full" disabled aria-describedby="guide-map-none">
              Open map
            </Button>
            <p id="guide-map-none" className="text-[13px] text-muted-foreground">
              Your camp hasn&apos;t published a map yet.
            </p>
          </>
        )}
      </div>
    </SectionCard>
  );
}
