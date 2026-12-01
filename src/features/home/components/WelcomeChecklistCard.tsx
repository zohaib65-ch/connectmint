"use client";

import { MoreHorizontalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import { dismissWelcomeChecklistAction } from "../actions";

/** HOME-01 item 5: compact welcome checklist with Continue (ONB-04) and Hide checklist. */
export function WelcomeChecklistCard({
  campId,
  base,
  doneCount,
  total,
}: {
  campId: string;
  base: string;
  doneCount: number;
  total: number;
}) {
  const router = useRouter();
  const online = useOnline();
  const [hidden, setHidden] = useState(false);
  const [pending, startTransition] = useTransition();
  if (hidden) return null;

  const hide = () =>
    startTransition(async () => {
      const result = await dismissWelcomeChecklistAction(campId);
      if (!result.ok) {
        toast.add({ title: "We couldn't hide the checklist", description: result.message, type: "error" });
        return;
      }
      setHidden(true);
      toast.add({ title: "Checklist hidden. You can find it in My Account.", type: "success" });
      router.refresh();
    });

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="font-heading text-base">Get started</CardTitle>
          <p className="text-sm text-muted-foreground">
            {doneCount} of {total} done
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label="More options for the welcome checklist"
                disabled={pending}
              />
            }
          >
            <MoreHorizontalIcon aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={!online} onClick={hide}>
              Hide checklist
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </CardHeader>
      <CardContent className="space-y-4">
        <Progress value={Math.round((doneCount / Math.max(total, 1)) * 100)} aria-label={`${doneCount} of ${total} done`} />
        <ButtonLink href={`${base}/welcome/checklist`} variant="outline" className="min-h-11">
          Continue
        </ButtonLink>
      </CardContent>
    </Card>
  );
}
