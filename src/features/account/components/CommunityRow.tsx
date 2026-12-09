"use client";

import { MoreHorizontalIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import type { Membership } from "@/lib/api/types";
import { clearOutbox, listOutbox, removeItem } from "@/lib/offline/outbox";
import { leaveCommunityAction } from "../actions";
import { FormAlert } from "@/features/profile-forms";
import { success } from "./toast";

/** Removes this camp's queued writes on this device. Cached pages are keyed by URL, so drop that camp's entries too. */
async function purgeCamp(campId: string, slug: string) {
  try {
    const items = await listOutbox();
    const mine = items.filter((i) => i.campId === campId);
    if (mine.length === items.length) await clearOutbox();
    else await Promise.all(mine.map((i) => removeItem(i.id)));
  } catch {
    // IndexedDB unavailable
  }
  if ("caches" in window) {
    for (const name of await caches.keys().catch(() => [] as string[])) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) if (new URL(req.url).pathname.startsWith(`/c/${slug}`)) await cache.delete(req);
    }
  }
}

export function CommunityRow({ membership, current }: { membership: Membership; current: boolean }) {
  const router = useRouter();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const active = membership.status === "active";
  const waiting = membership.membershipStatus === "pending_verification";

  const leave = async () => {
    setPending(true);
    setErrors([]);
    const result = await leaveCommunityAction(membership.campId);
    if (!result.ok) {
      setPending(false);
      setErrors([
        result.problem.code === "last_admin"
          ? "You're the only camp admin. Make someone else an admin before you leave."
          : (result.problem.detail ?? "Try again in a moment."),
      ]);
      return;
    }
    await purgeCamp(membership.campId, membership.slug);
    success(`You left ${membership.name}`);
    setOpen(false);
    if (current) router.push("/communities");
    else router.refresh();
  };

  return (
    <li>
      <Item variant="outline" className="rounded-card bg-card">
        <ItemMedia>
          <Avatar className="size-10 rounded-control">
            {membership.logoUrl ? <AvatarImage src={membership.logoUrl} alt="" /> : null}
            <AvatarFallback className="rounded-control text-sm font-medium text-primary-foreground" style={{ backgroundColor: membership.brandColor }}>
              {membership.initials}
            </AvatarFallback>
          </Avatar>
        </ItemMedia>
        <ItemContent className="min-w-0">
          <ItemTitle className="flex flex-wrap items-center gap-2">
            {membership.name}
            {current ? <Badge>Current</Badge> : null}
            {waiting ? <StatusBadge status="pending_verification" label="Waiting for verification" size="sm" /> : null}
            {!active && !waiting ? (
              <StatusBadge
                status={membership.status === "suspended" ? "deactivated" : "pending"}
                label={membership.status === "grace" ? "Grace period" : undefined}
                size="sm"
              />
            ) : null}
          </ItemTitle>
          <ItemDescription>
            {waiting
              ? "Your camp admin is checking your household. You can open this community once they verify it."
              : membership.roleLabel}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          {!current && !waiting ? (
            <ButtonLink href={`/c/${membership.slug}/home`} variant="outline" className="min-h-11">
              Open
            </ButtonLink>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" className="size-11" aria-label={`More actions for ${membership.name}`} />}
            >
              <MoreHorizontalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" disabled={!online} onClick={() => setOpen(true)}>
                Leave community
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </ItemActions>
      </Item>
      <AlertDialog
        open={open}
        onOpenChange={(next) => {
          if (pending) return;
          setOpen(next);
          if (!next) {
            setTyped("");
            setErrors([]);
          }
        }}
      >
        <AlertDialogContent className="rounded-overlay shadow-overlay">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-heading">Leave {membership.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              You&apos;ll lose access straight away. Your posts and records stay with the camp.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <FormAlert messages={errors} />
          <Field>
            <FieldLabel htmlFor={`leave-${membership.slug}`}>Type {membership.name} to confirm</FieldLabel>
            <Input placeholder={membership.name} id={`leave-${membership.slug}`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </Field>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={pending || typed.trim() !== membership.name || !online}
              aria-busy={pending}
              onClick={(e) => {
                e.preventDefault();
                void leave();
              }}
            >
              {pending ? <Spinner aria-hidden /> : null}
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}
