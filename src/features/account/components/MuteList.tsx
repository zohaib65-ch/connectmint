"use client";

import { BellOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import type { Mute } from "@/lib/api/domains/account/types";
import { formatInZone } from "@/lib/format/date";
import { unmuteAction } from "../actions";
import { failure, success } from "./toast";

function MuteRow({ mute, campId, timeZone }: { mute: Mute; campId: string; timeZone: string }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  return (
    <li>
      <Item variant="outline" className="rounded-card bg-card">
        <ItemContent>
          <ItemTitle>{mute.label}</ItemTitle>
          <ItemDescription>
            {mute.until ? (
              <>
                Until <time dateTime={mute.until}>{formatInZone(mute.until, "dateLong", timeZone)}</time>
              </>
            ) : (
              "Until you turn it back on"
            )}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={!online || pending}
            aria-busy={pending}
            aria-label={`Unmute ${mute.label}`}
            onClick={() =>
              startTransition(async () => {
                const result = await unmuteAction(campId, mute.id);
                if (!result.ok) {
                  failure("Couldn't unmute", result.problem.detail ?? "Try again in a moment.");
                  return;
                }
                success(`${mute.label} unmuted`);
                router.refresh();
              })
            }
          >
            {pending ? <Spinner aria-hidden /> : null}
            Unmute
          </Button>
        </ItemActions>
      </Item>
    </li>
  );
}

/** Active mutes with Unmute. */
export function MuteList({ mutes, campId, timeZone }: { mutes: Mute[]; campId: string; timeZone: string }) {
  return (
    <section aria-labelledby="mutes-title" className="space-y-3">
      <h2 id="mutes-title" className="text-lg">
        Muted
      </h2>
      {mutes.length === 0 ? (
        <EmptyState icon={BellOffIcon} title="Nothing muted" description="Things you mute show here. You haven't muted anything." />
      ) : (
        <ul className="space-y-2">
          {mutes.map((m) => (
            <MuteRow key={m.id} mute={m} campId={campId} timeZone={timeZone} />
          ))}
        </ul>
      )}
    </section>
  );
}
