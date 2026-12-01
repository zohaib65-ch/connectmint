"use client";

import { LaptopIcon, SmartphoneIcon, TabletIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { DateText } from "@/components/shared/display/DateText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import type { AuthSession } from "@/lib/api/domains/account/types";
import { revokeOtherSessionsAction, revokeSessionAction } from "../actions";
import { failure, success } from "./toast";

function DeviceIcon({ device }: { device: string }) {
  if (/phone/i.test(device)) return <SmartphoneIcon aria-hidden />;
  if (/tab|ipad/i.test(device)) return <TabletIcon aria-hidden />;
  return <LaptopIcon aria-hidden />;
}

function SessionRow({ s, timeZone }: { s: AuthSession; timeZone: string }) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  return (
    <li>
      <Item variant="outline" className="rounded-card bg-card">
        <ItemMedia variant="icon">
          <DeviceIcon device={s.device} />
        </ItemMedia>
        <ItemContent>
          <ItemTitle className="flex flex-wrap items-center gap-2">
            {s.device}, {s.browser}
            {s.current ? <Badge variant="secondary">This device</Badge> : null}
          </ItemTitle>
          <ItemDescription>
            {s.location ? `${s.location} (approximate). ` : ""}
            {s.current ? (
              "Active now"
            ) : (
              <>
                Last active <DateText value={s.lastActiveAt} format="relative" timeZone={timeZone} />
              </>
            )}
          </ItemDescription>
        </ItemContent>
        {!s.current ? (
          <ItemActions>
            <Button
              variant="outline"
              className="min-h-11"
              disabled={!online || pending}
              aria-busy={pending}
              aria-label={`Sign out ${s.device}`}
              onClick={() =>
                startTransition(async () => {
                  const result = await revokeSessionAction(s.id);
                  if (!result.ok) {
                    failure("Couldn't sign out that device", result.problem.detail ?? "Try again in a moment.");
                    return;
                  }
                  success("Device signed out");
                  router.refresh();
                })
              }
            >
              {pending ? <Spinner aria-hidden /> : null}
              Sign out
            </Button>
          </ItemActions>
        ) : null}
      </Item>
    </li>
  );
}

/** "Where you're signed in": devices with last active time, and sign out of the others. */
export function SessionList({ sessions, timeZone }: { sessions: AuthSession[]; timeZone: string }) {
  const router = useRouter();
  const online = useOnline();
  const others = sessions.filter((s) => !s.current).length;
  return (
    <section aria-labelledby="sessions-title" className="space-y-3">
      <h2 id="sessions-title" className="text-lg">
        Where you&apos;re signed in
      </h2>
      <ul className="space-y-2">
        {sessions.map((s) => (
          <SessionRow key={s.id} s={s} timeZone={timeZone} />
        ))}
      </ul>
      {others === 0 ? (
        <p className="text-sm text-muted-foreground">You&apos;re only signed in on this device.</p>
      ) : (
        <ConfirmDialog
          trigger={
            <Button variant="outline" disabled={!online}>
              Sign out of other devices
            </Button>
          }
          title="Sign out everywhere except this device?"
          description={`${others} other ${others === 1 ? "device" : "devices"} will need to sign in again.`}
          confirmLabel="Sign out other devices"
          tone="destructive"
          onConfirm={async () => {
            const result = await revokeOtherSessionsAction();
            if (!result.ok) {
              failure("Couldn't sign out other devices", result.problem.detail ?? "Try again in a moment.");
              return false;
            }
            success("Other devices signed out");
            router.refresh();
          }}
        />
      )}
    </section>
  );
}
