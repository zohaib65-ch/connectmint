"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { Badge } from "@/components/ui/badge";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { CircleUserIcon, LogOutIcon, RotateCcwIcon, UsersRoundIcon } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { clearLocalData } from "@/lib/offline/clear-local-data";
import { resetDemoAction, signInAsAction, signOutAction } from "@/features/auth/actions";
import type { DemoAccount } from "@/lib/api/types";

export type AccountMenuProps = {
  name: string;
  email: string;
  initials: string;
  accountHref: string;
  currentEmail: string;
  /** Mock mode only; null in real mode hides "Switch account" and "Reset demo data". */
  demoAccounts: DemoAccount[] | null;
};

export function AccountMenu({ name, email, accountHref, currentEmail, demoAccounts }: AccountMenuProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11 rounded-full" />}>
        <span className="sr-only">Account menu for {name}</span>
        <Avatar aria-hidden className="size-9">
          <AvatarFallback className="bg-secondary text-sm font-medium">
            <PersonPlaceholder className="text-primary" />
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-64 shadow-popover">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-normal">
            <span className="block font-medium text-foreground">{name}</span>
            <span className="block truncate text-muted-foreground">{email}</span>
            {demoAccounts ? (
              <Badge variant="secondary" className="mt-1.5 h-5 rounded-full text-xs">
                Demo data
              </Badge>
            ) : null}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href={accountHref} />}>
          <CircleUserIcon aria-hidden />
          My account
        </DropdownMenuItem>
        {demoAccounts ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={pending}>
                <UsersRoundIcon aria-hidden />
                Switch account
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-80 min-w-64 overflow-y-auto shadow-popover">
                {demoAccounts.map((a) => (
                  <DropdownMenuItem
                    key={a.key}
                    disabled={a.email === currentEmail}
                    onClick={() => startTransition(async () => void (await signInAsAction(a.key, null)))}
                  >
                    <span className="grid leading-tight">
                      <span className="font-medium">{a.name}</span>
                      <span className="text-xs text-muted-foreground">{a.description}</span>
                    </span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuItem
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  const result = await resetDemoAction();
                  if (result.ok) {
                    toast.add({ title: "Demo data reset", description: "Everything is back to the starting state.", type: "success" });
                    router.refresh();
                  }
                })
              }
            >
              <RotateCcwIcon aria-hidden />
              Reset demo data
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              await clearLocalData();
              await signOutAction();
            })
          }
        >
          <LogOutIcon aria-hidden />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
