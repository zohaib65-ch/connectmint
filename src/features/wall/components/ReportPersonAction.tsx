"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { blockPersonAction, unblockPersonAction } from "../actions";
import { ConfirmAction } from "./ConfirmAction";
import { MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import { ReportFlow } from "./ReportFlow";

/**
 * DIR-04 "Report profile": a More menu with "Report profile" and the ReportDialog, posting
 * POST /camps/{campId}/reports with targetType "profile" (queue source "directory_profile"), plus Block or Unblock on the shared camp block list. The dialog sits outside the menu so it stays open when the
 * menu closes. Never render it on the viewer's own profile.
 */
export function ReportPersonAction({
  campId,
  personId,
  personName,
  blocked = false,
  emergencyContacts,
}: {
  campId: string;
  personId: string;
  personName: string;
  /** The viewer already blocked this person (PersonProfile.viewer.youBlocked). */
  blocked?: boolean;
  emergencyContacts: EmergencyContact[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const first = personName.split(" ")[0] ?? personName;
  const unblock = async () => {
    const r = await unblockPersonAction({ campId, personId });
    if (!r.ok) return toast.add({ title: "Not unblocked", description: r.problem.detail ?? "Try again.", type: "error" });
    toast.add({ title: `${personName} unblocked`, type: "success" });
    router.refresh();
  };
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-11" />}>
          <MoreHorizontalIcon aria-hidden />
          <span className="sr-only">More actions for {personName}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setOpen(true)}>Report profile</DropdownMenuItem>
          {blocked ? (
            <DropdownMenuItem onClick={() => void unblock()}>Unblock {first}</DropdownMenuItem>
          ) : (
            <DropdownMenuItem variant="destructive" onClick={() => setConfirmBlock(true)}>
              Block {first}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmAction
        open={confirmBlock}
        onOpenChange={setConfirmBlock}
        title={`Block ${personName}?`}
        description="You won't see their posts or comments anywhere in the camp, and you can't message or mention each other."
        confirmLabel={`Block ${first}`}
        destructive
        onConfirm={async () => {
          const r = await blockPersonAction({ campId, personId });
          if (!r.ok && r.problem.code !== "duplicate") {
            toast.add({ title: "Not blocked", description: r.problem.detail ?? "Try again.", type: "error" });
            return false;
          }
          toast.add({ title: `${personName} blocked`, type: "success" });
          router.refresh();
        }}
      />
      <ReportFlow
        campId={campId}
        target={{ type: "profile", id: personId }}
        open={open}
        onOpenChange={setOpen}
        emergencyContacts={emergencyContacts}
      />
    </>
  );
}
