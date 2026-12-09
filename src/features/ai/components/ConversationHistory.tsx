"use client";

// One agent's conversations, newest first, with delete. A column on desktop, a bottom Sheet on mobile.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EllipsisVerticalIcon, HistoryIcon, MessagesSquareIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import type { Conversation } from "@/lib/api/domains/ai/types";
import { deleteConversationAction } from "../actions";
import { AI_OFFLINE } from "../labels";

type Props = {
  items: Conversation[];
  activeId: string | null;
  agentName: string;
  chatHref: string;
  campId: string;
  timeZone: string;
  online: boolean;
};

function HistoryList({ items, activeId, agentName, chatHref, campId, timeZone, online }: Props) {
  const router = useRouter();
  const [deleting, setDeleting] = useState<Conversation | null>(null);
  if (!items.length)
    return (
      <EmptyState
        icon={MessagesSquareIcon}
        title={`Your ${agentName} conversations show here`}
        description="You haven't started one yet. Ask a question below."
        className="border-0 p-4"
      />
    );
  return (
    <>
      <ItemGroup className="rounded-card border bg-card">
        {items.map((c) => (
          <Item key={c.id} size="sm" aria-current={c.id === activeId ? "page" : undefined}>
            <ItemContent>
              <ItemTitle>
                <Link href={`${chatHref}?c=${c.id}`} className="line-clamp-2 after:absolute after:inset-0">
                  {c.title}
                </Link>
              </ItemTitle>
              <ItemDescription>
                <DateText value={c.lastMessageAt} format="relative" timeZone={timeZone} />
              </ItemDescription>
            </ItemContent>
            <ItemActions className="relative z-10">
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Options for ${c.title}`} />}>
                  <EllipsisVerticalIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" disabled={!online} onClick={() => setDeleting(c)}>
                    {online ? "Delete conversation" : AI_OFFLINE}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete this conversation?"
        description="It's removed for good."
        confirmLabel="Delete conversation"
        tone="destructive"
        onConfirm={async () => {
          if (!deleting) return;
          const r = await deleteConversationAction({ campId, conversationId: deleting.id });
          if (!r.ok) {
            toast.add({ title: "The conversation wasn't deleted", description: r.problem.detail ?? "Try again.", type: "error" });
            return false;
          }
          toast.add({ title: "Conversation deleted", type: "success" });
          if (deleting.id === activeId) router.replace(chatHref);
          else router.refresh();
        }}
      />
    </>
  );
}

export function ConversationHistory(props: Props) {
  return (
    <div className="flex flex-col gap-3">
      <ButtonLink href={props.chatHref} variant="outline">
        <PlusIcon aria-hidden />
        New conversation
      </ButtonLink>
      <ScrollArea className="max-h-[60dvh]">
        <HistoryList {...props} />
      </ScrollArea>
    </div>
  );
}

export function HistorySheet(props: Props) {
  // Closes itself when another conversation opens (the ?c= value changes).
  const [openFor, setOpenFor] = useState<string | null | undefined>(undefined);
  const open = openFor !== undefined && openFor === props.activeId;
  return (
    <Sheet open={open} onOpenChange={(o) => setOpenFor(o ? props.activeId : undefined)}>
      <SheetTrigger render={<Button variant="outline" />}>
        <HistoryIcon aria-hidden />
        History
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-overlay">
        <SheetHeader>
          <SheetTitle>Conversations</SheetTitle>
          <SheetDescription>Only you can see these.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-4">
          <ConversationHistory {...props} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
