"use client";

import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Button } from "@/components/ui/button";
import { useOnline } from "@/hooks/use-online";
import { cn } from "@/lib/utils";

/** `Create group` goes to GRP-02; disabled offline with its reason. */
export function CreateGroupLink({ href, className }: { href: string; className?: string }) {
  const online = useOnline();
  if (!online)
    return (
      <span className={cn("flex flex-col items-start gap-1", className)}>
        <Button className="h-11" disabled>
          <PlusIcon aria-hidden />
          Create group
        </Button>
        <span className="text-[13px] text-muted-foreground">You&apos;re offline. Connect to create a group.</span>
      </span>
    );
  return (
    <ButtonLink href={href} className={cn("h-11", className)}>
      <PlusIcon aria-hidden />
      Create group
    </ButtonLink>
  );
}
