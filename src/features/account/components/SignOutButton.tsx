"use client";

import { LogOutIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import { clearLocalData } from "@/lib/offline/clear-local-data";
import { listOutbox, onOutboxChange } from "@/lib/offline/outbox";
import { accountSignOutAction } from "../actions";

/** ACC-01 Sign out: clears caches and the outbox, warning first when unsynced changes would be lost. */
export function SignOutButton() {
  const online = useOnline();
  const [queued, setQueued] = useState(0);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const read = () =>
      listOutbox()
        .then((items) => setQueued(items.length))
        .catch(() => setQueued(0));
    read();
    return onOutboxChange(read);
  }, []);

  const signOut = async () => {
    await clearLocalData();
    await accountSignOutAction();
  };

  const button = (
    <Button variant="outline" disabled={!online || pending} aria-busy={pending}>
      {pending ? <Spinner aria-hidden /> : <LogOutIcon aria-hidden />}
      Sign out
    </Button>
  );

  return (
    <div className="flex flex-col items-start gap-1">
      {queued > 0 ? (
        <ConfirmDialog
          trigger={button}
          title={`Sign out and delete ${queued} unsynced ${queued === 1 ? "change" : "changes"}?`}
          description="They haven't reached the server yet."
          confirmLabel="Sign out"
          tone="destructive"
          onConfirm={signOut}
        />
      ) : (
        <Button variant="outline" disabled={!online || pending} aria-busy={pending} onClick={() => startTransition(signOut)}>
          {pending ? <Spinner aria-hidden /> : <LogOutIcon aria-hidden />}
          Sign out
        </Button>
      )}
      {!online ? <span className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to sign out.</span> : null}
    </div>
  );
}
