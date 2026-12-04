"use client";

import { useState } from "react";
import { MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import { ReportFlow } from "./ReportFlow";

/**
 * DIR-04 "Report profile": a More menu with "Report profile" and the ReportDialog, posting
 * POST /camps/{campId}/reports with targetType "profile". The dialog sits outside the menu so it stays open when the
 * menu closes. Never render it on the viewer's own profile.
 */
export function ReportPersonAction({
  campId,
  personId,
  personName,
  emergencyContacts,
}: {
  campId: string;
  personId: string;
  personName: string;
  emergencyContacts: EmergencyContact[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="size-11" />}>
          <MoreHorizontalIcon aria-hidden />
          <span className="sr-only">More actions for {personName}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setOpen(true)}>Report profile</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
