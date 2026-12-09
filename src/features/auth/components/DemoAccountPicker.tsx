"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { ChevronRightIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import type { DemoAccount } from "@/lib/api/types";
import { signInAsAction } from "../actions";

/** Mock mode only: sign in as any seeded test account. */
export function DemoAccountPicker({ accounts }: { accounts: DemoAccount[] }) {
  const next = useSearchParams().get("next");
  const [pending, startTransition] = useTransition();
  const [active, setActive] = useState<string | null>(null);
  return (
    <section aria-labelledby="demo-title" className="flex w-full flex-col gap-3 rounded-card border bg-card p-4 shadow-card md:p-5">
      <div className="flex items-center gap-2">
        <h2 id="demo-title" className="text-lg">
          Sign in as
        </h2>
        <Badge variant="outline" className="rounded-full border-primary/40 bg-secondary text-primary">
          Demo data
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">Pick a test account to see the app as that person.</p>
      <ul className="divide-y overflow-hidden rounded-control border">
        {accounts.map((a) => (
          <li key={a.key}>
            <Item
              size="sm"
              render={
                <Button
                  variant="ghost"
                  type="button"
                  disabled={pending}
                  aria-busy={pending && active === a.key}
                  onClick={() => {
                    setActive(a.key);
                    startTransition(async () => {
                      await signInAsAction(a.key, next);
                    });
                  }}
                />
              }
              className="h-auto min-h-11 w-full flex-nowrap justify-start rounded-none text-left font-normal hover:bg-muted"
            >
              <ItemMedia>
                <Avatar className="size-9">
                  <AvatarFallback className="bg-muted">
                    <PersonPlaceholder />
                  </AvatarFallback>
                </Avatar>
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full truncate">{a.name}</ItemTitle>
                <ItemDescription className="w-full truncate" title={a.description}>
                  {a.description}
                </ItemDescription>
              </ItemContent>
              <ItemActions className="shrink-0">
                {pending && active === a.key ? <Spinner /> : <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />}
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
    </section>
  );
}
