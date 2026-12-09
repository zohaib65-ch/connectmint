"use client";

import { useState } from "react";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { useOnline } from "@/hooks/use-online";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import type { BusProgramSettings } from "@/lib/api/domains/bus/types";
import { saveBusSettingsAction } from "../../actions";
import { useBusAction } from "../BusClient";

/** BUS-10 camp-level switch: location-based ETA for the whole bus programme. Off means manual statuses only. */
export function EtaSettingCard({ campId, settings, readOnly }: { campId: string; settings: BusProgramSettings; readOnly: boolean }) {
  const online = useOnline();
  const { exec, busy } = useBusAction();
  const [s, setS] = useState(settings);
  return (
    <SectionCard title="Location-based ETA">
      <Field orientation="horizontal" className="items-start gap-3">
        <Switch
          id="bus-eta-camp"
          className="mt-0.5"
          checked={s.locationEta}
          disabled={readOnly || !online || busy === "eta"}
          onCheckedChange={(v) =>
            void exec("eta", () => saveBusSettingsAction({ campId, locationEta: Boolean(v), version: s.version }), {
              success: v ? "Location-based ETA turned on" : "Location-based ETA turned off",
              onOk: (d) => setS(d),
            })
          }
        />
        <FieldContent>
          <FieldLabel htmlFor="bus-eta-camp">Show families an estimated arrival time</FieldLabel>
          <FieldDescription>
            Works only on routes with ETA allowed, and only while an on-duty volunteer or bus personnel has agreed to share their location.
            When off, families see manual statuses only.
            {!online ? " You're offline." : ""}
          </FieldDescription>
        </FieldContent>
      </Field>
    </SectionCard>
  );
}
