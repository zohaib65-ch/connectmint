"use client";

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

const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

/** Mock mode only: sign in as any seeded test account. */
export function DemoAccountPicker({ accounts }: { accounts: DemoAccount[] }) {
  const next = useSearchParams().get("next");
  const [pending, startTransition] = useTransition();
  const [active, setActive] = useState<string | null>(null);
  return (
    <section aria-labelledby="demo-title" className="w-full space-y-3 lg:max-w-md">
      <div className="flex items-center gap-2">
        <h2 id="demo-title" className="text-lg">
          Sign in as
        </h2>
        <Badge variant="outline" className="rounded-control border-attention bg-attention-soft text-foreground">
          Demo data
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">This build runs on demo data. Pick a test account to see the app as that person.</p>
      <ul className="divide-y overflow-hidden rounded-card border bg-card shadow-card">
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
              className="h-auto min-h-11 w-full justify-start rounded-none text-left font-normal hover:bg-muted"
            >
              <ItemMedia>
                <Avatar className="size-9">
                  <AvatarFallback className="bg-secondary text-sm font-medium">{initials(a.name)}</AvatarFallback>
                </Avatar>
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{a.name}</ItemTitle>
                <ItemDescription>{a.description}</ItemDescription>
              </ItemContent>
              <ItemActions>
                {pending && active === a.key ? <Spinner /> : <ChevronRightIcon aria-hidden className="size-4 text-muted-foreground" />}
              </ItemActions>
            </Item>
          </li>
        ))}
      </ul>
    </section>
  );
}
