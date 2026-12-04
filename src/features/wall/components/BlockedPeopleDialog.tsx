"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toast";
import type { BlockedPerson } from "@/lib/api/domains/wall/types";
import { listBlocksAction, unblockPersonAction } from "../actions";

/** GET /me/blocks with Unblock (rule 12). */
export function BlockedPeopleDialog({ campId, open, onOpenChange }: { campId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const [list, setList] = useState<BlockedPerson[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    listBlocksAction({ campId }).then((r) => {
      if (!live) return;
      if (r.ok) setList(r.data);
      else setFailed(true);
    });
    return () => {
      live = false;
    };
  }, [open, campId]);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(o) => {
        if (!o) {
          setList(null);
          setFailed(false);
        }
        onOpenChange(o);
      }}
      title="Blocked people"
      description="You don't see posts or comments from people you block, and they can't mention you."
    >
      {failed ? (
        <p className="text-sm">We couldn&apos;t load the list. Close this and try again.</p>
      ) : list === null ? (
        <Spinner aria-label="Loading" />
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">You haven&apos;t blocked anyone.</p>
      ) : (
        <ul className="flex flex-col divide-y">
          {list.map((b) => (
            <li key={b.person.id} className="flex items-center justify-between gap-2 py-2">
              <span className="font-medium">{b.person.name}</span>
              <Button
                variant="outline"
                className="h-11"
                onClick={async () => {
                  const r = await unblockPersonAction({ campId, personId: b.person.id });
                  if (!r.ok) return toast.add({ title: "Not unblocked", description: r.problem.detail ?? "Try again.", type: "error" });
                  toast.add({ title: `${b.person.name} unblocked`, type: "success" });
                  setList((l) => l?.filter((x) => x.person.id !== b.person.id) ?? null);
                  router.refresh();
                }}
              >
                Unblock
              </Button>
            </li>
          ))}
        </ul>
      )}
    </ResponsiveDialog>
  );
}
