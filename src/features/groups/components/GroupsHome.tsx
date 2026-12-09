"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellOffIcon, CompassIcon, MailIcon, PlusIcon, ScanLineIcon, SearchIcon, UsersIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DateText } from "@/components/shared/display/DateText";
import { QrScanner } from "@/components/shared/media/QrScanner";
import { ResponsiveDialog } from "@/components/shared/overlays/ResponsiveDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useOnline } from "@/hooks/use-online";
import { cn } from "@/lib/utils";
import type { GroupCategory, GroupInvitation, GroupList, GroupSummary } from "@/lib/api/domains/groups/types";
import { cancelJoinRequestAction, declineInviteAction, joinGroupAction } from "../actions";
import { roleLabels } from "../labels";
import { GroupAvatar, GroupBadges, memberLabel } from "./GroupBits";

type Props = {
  campId: string;
  base: string;
  timeZone: string;
  tab: "mine" | "discover";
  q: string;
  category: string;
  list: GroupList;
  categories: GroupCategory[];
};

/** Pulls the invite code out of a scanned link (`…/groups/join/CODE`) or a typed code. */
export function inviteCodeFrom(text: string): string | null {
  const trimmed = text.trim();
  const match = trimmed.match(/groups\/join\/([A-Za-z0-9]+)/);
  if (match) return match[1]!;
  return /^[A-Za-z0-9]{4,40}$/.test(trimmed) ? trimmed.toUpperCase() : null;
}

/** GRP-01: My groups, Discover by category with search, and invitations. */
export function GroupsHome({ campId, base, timeZone, tab, q, category, list, categories }: Props) {
  const router = useRouter();
  const online = useOnline();
  const [pending, start] = useTransition();
  const [search, setSearch] = useState(q);
  const [scanOpen, setScanOpen] = useState(false);
  const [requesting, setRequesting] = useState<GroupSummary | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const groupsBase = `${base}/groups`;

  function push(next: { q?: string; category?: string }) {
    const sp = new URLSearchParams();
    if (tab === "discover") sp.set("tab", "discover");
    const nq = next.q ?? search;
    const nc = next.category ?? category;
    if (nq.trim()) sp.set("q", nq.trim());
    if (nc) sp.set("category", nc);
    start(() => router.replace(`${groupsBase}${sp.size ? `?${sp}` : ""}`, { scroll: false }));
  }

  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null);
  function onSearch(value: string) {
    setSearch(value);
    if (timer) clearTimeout(timer);
    setTimer(setTimeout(() => push({ q: value }), 300));
  }

  async function join(g: GroupSummary, message?: string) {
    setBusy(g.id);
    const r = await joinGroupAction({ campId, groupId: g.id, message });
    setBusy(null);
    if (!r.ok) {
      toast.add({ title: r.problem.detail ?? "Couldn't join the group. Try again.", type: "error" });
      return false;
    }
    if (r.data.state === "member") {
      toast.add({ title: `You joined ${g.name}`, type: "success" });
      router.push(`${groupsBase}/${g.id}`);
    } else {
      toast.add({ title: "Request sent. An admin will review it.", type: "success" });
      router.refresh();
    }
    return true;
  }

  async function cancelRequest(g: GroupSummary) {
    setBusy(g.id);
    const r = await cancelJoinRequestAction({ campId, groupId: g.id });
    setBusy(null);
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't cancel the request.", type: "error" });
    toast.add({ title: "Request cancelled", type: "success" });
    router.refresh();
  }

  async function decline(inv: GroupInvitation) {
    setBusy(inv.code);
    const r = await declineInviteAction({ campId, code: inv.code });
    setBusy(null);
    if (!r.ok) return toast.add({ title: r.problem.detail ?? "Couldn't decline the invitation.", type: "error" });
    toast.add({ title: "Invitation declined", type: "success" });
    router.refresh();
  }

  const create = list.canCreate ? (
    <ButtonLink href={`${groupsBase}/new`} className="h-11">
      <PlusIcon aria-hidden />
      Create group
    </ButtonLink>
  ) : (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} />}>
        <Button className="h-11" disabled>
          <PlusIcon aria-hidden />
          Create group
        </Button>
      </TooltipTrigger>
      <TooltipContent>{list.createBlockedReason}</TooltipContent>
    </Tooltip>
  );

  const filtered = Boolean(q || category);

  function action(g: GroupSummary, full = false) {
    const w = full ? "h-11 w-full" : "h-11";
    if (g.joinState === "member")
      return (
        <ButtonLink href={`${groupsBase}/${g.id}`} variant="outline" className={w}>
          Open
        </ButtonLink>
      );
    if (g.joinState === "requested")
      return (
        <Button variant="outline" className={w} disabled={!online || busy === g.id} onClick={() => void cancelRequest(g)}>
          {busy === g.id ? <Spinner aria-hidden /> : null}
          Requested · Cancel
        </Button>
      );
    if (g.joinState === "banned") return <p className="text-sm text-muted-foreground">You can&apos;t join this group.</p>;
    if (g.visibility === "public")
      return (
        <Button className={w} disabled={!online || busy === g.id} onClick={() => void join(g)}>
          {busy === g.id ? <Spinner aria-hidden /> : null}
          Join
        </Button>
      );
    return (
      <Button variant="outline" className={w} disabled={!online} onClick={() => (setNote(""), setRequesting(g))}>
        Request to join
      </Button>
    );
  }

  return (
    <>
      <PageHeader
        title="Groups"
        description="Chat, plan and get together with neighbours who share your interests."
        actions={
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <InputGroup className="h-11 w-full bg-card sm:w-64">
              <InputGroupAddon>{pending ? <Spinner aria-hidden /> : <SearchIcon aria-hidden />}</InputGroupAddon>
              <InputGroupInput
                type="search"
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="Search groups"
                aria-label="Search groups"
                className="text-base md:text-sm"
              />
            </InputGroup>
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              onClick={() => setScanOpen(true)}
              disabled={!online}
              aria-label="Scan invite"
            >
              <ScanLineIcon aria-hidden />
            </Button>
            <div className="flex-1 sm:flex-none [&>*]:w-full">{create}</div>
          </div>
        }
      />
      <OfflineBanner message="You're offline. Showing groups from your last visit. Joining needs a connection." />
      {!list.canCreate && list.createBlockedReason ? (
        <p className="mb-4 text-sm text-muted-foreground sm:hidden">{list.createBlockedReason}</p>
      ) : null}

      {tab === "mine" && list.invitations.length ? (
        <section aria-labelledby="grp-inv" className="mb-6 rounded-card border border-primary/15 bg-accent p-4 shadow-card">
          <h2 id="grp-inv" className="mb-3 flex items-center gap-2 text-base font-semibold text-primary">
            <MailIcon aria-hidden className="size-4" />
            {list.invitations.length === 1 ? "You have an invitation" : `You have ${list.invitations.length} invitations`}
          </h2>
          <ul className="space-y-3">
            {list.invitations.map((inv) => (
              <li key={inv.code} className="flex flex-wrap items-center gap-3 rounded-card bg-card p-3">
                <GroupAvatar group={inv.group} size={44} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{inv.group.name}</p>
                  <p className="text-sm text-muted-foreground">
                    {inv.invitedBy.name} invited you · <DateText value={inv.invitedAt} format="relative" timeZone={timeZone} />
                  </p>
                </div>
                <div className="flex w-full gap-2 sm:w-auto">
                  <Button
                    variant="outline"
                    className="h-11 flex-1 sm:flex-none"
                    disabled={!online || busy === inv.code}
                    onClick={() => void decline(inv)}
                  >
                    Decline
                  </Button>
                  <ButtonLink href={`${groupsBase}/join/${inv.code}`} className="h-11 flex-1 sm:flex-none">
                    Accept
                  </ButtonLink>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <NavTabs
        label="Groups"
        active={tab}
        tabs={[
          { id: "mine", label: "My groups", href: groupsBase },
          { id: "discover", label: "Discover", href: `${groupsBase}?tab=discover` },
        ]}
        className="mb-4"
      />

      {tab === "discover" ? (
        <ScrollArea className="mb-4 w-full">
          <ToggleGroup
            aria-label="Category"
            value={[category || "all"]}
            onValueChange={(v: string[]) => {
              const next = v[0] ?? "all";
              push({ category: next === "all" ? "" : next });
            }}
            className="w-max gap-2 pb-2"
          >
            {[{ id: "all", label: "All" }, ...categories].map((c) => (
              <ToggleGroupItem
                key={c.id}
                value={c.id}
                className="h-11 rounded-full border bg-card px-4 data-[pressed]:border-primary data-[pressed]:bg-primary data-[pressed]:text-primary-foreground"
              >
                {c.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      ) : null}

      <div aria-busy={pending} className={pending ? "opacity-60 transition-opacity" : undefined}>
        {list.items.length === 0 ? (
          filtered ? (
            <EmptyState
              icon={SearchIcon}
              title="No groups match"
              description="Try another word or category."
              action={
                <Button variant="outline" className="h-11" onClick={() => (setSearch(""), push({ q: "", category: "" }))}>
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              icon={tab === "mine" ? UsersIcon : CompassIcon}
              title={tab === "mine" ? "You're not in any groups yet" : "No groups to discover yet"}
              description={
                tab === "mine"
                  ? "Find a group for something you enjoy, or start one and invite your neighbours."
                  : "Be the first to start one. Private and invite-only groups don't show here."
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {list.canCreate ? (
                    <ButtonLink href={`${groupsBase}/new`} className="h-11">
                      <PlusIcon aria-hidden />
                      Create your first group
                    </ButtonLink>
                  ) : null}
                  {tab === "mine" ? (
                    <ButtonLink href={`${groupsBase}?tab=discover`} variant="outline" className="h-11">
                      <CompassIcon aria-hidden />
                      Discover groups
                    </ButtonLink>
                  ) : null}
                </div>
              }
            />
          )
        ) : tab === "mine" ? (
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
            {list.items.map((g) => (
              <li key={g.id}>
                <Link
                  href={`${groupsBase}/${g.id}`}
                  className="flex h-full items-start gap-3 rounded-card border bg-card p-4 shadow-card transition-colors hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <GroupAvatar group={g} size={52} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-semibold">{g.name}</p>
                      {g.muted ? <BellOffIcon aria-label="Muted" className="size-4 shrink-0 text-muted-foreground" /> : null}
                      {g.lastMessage ? (
                        <DateText
                          value={g.lastMessage.at}
                          format="relative"
                          timeZone={timeZone}
                          className="ms-auto shrink-0 text-xs text-muted-foreground"
                        />
                      ) : null}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <Badge variant="secondary">{g.category.label}</Badge>
                      <span>{memberLabel(g.memberCount)}</span>
                      {g.myRole && g.myRole !== "member" ? <Badge variant="outline">{roleLabels[g.myRole]}</Badge> : null}
                      {g.archived ? <Badge variant="outline">Archived</Badge> : null}
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <p
                        className={cn(
                          "min-w-0 flex-1 truncate text-sm",
                          g.unread ? "font-medium text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {g.lastMessage?.preview ?? "No messages yet"}
                      </p>
                      {g.unread ? (
                        <Badge className="shrink-0 bg-highlight text-primary" aria-label={`${g.unread} unread`}>
                          {g.unread > 99 ? "99+" : g.unread}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {list.items.map((g) => (
              <li key={g.id} className="flex flex-col rounded-card border bg-card p-4 shadow-card">
                <div className="flex items-start gap-3">
                  <GroupAvatar group={g} size={52} />
                  <div className="min-w-0 flex-1">
                    {g.visibility === "public" ? (
                      <Link href={`${groupsBase}/${g.id}`} className="block truncate font-semibold hover:underline">
                        {g.name}
                      </Link>
                    ) : (
                      <p className="truncate font-semibold">{g.name}</p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <Badge variant="secondary">{g.category.label}</Badge>
                      <span>{memberLabel(g.memberCount)}</span>
                    </div>
                  </div>
                </div>
                <p className="mt-3 line-clamp-2 flex-1 text-sm text-muted-foreground">{g.description || "No description yet."}</p>
                <div className="mt-3">
                  <GroupBadges group={g} showRole={false} />
                </div>
                <div className="mt-4">{action(g, true)}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ResponsiveDialog
        open={requesting !== null}
        onOpenChange={(o) => !o && setRequesting(null)}
        title={`Ask to join ${requesting?.name ?? ""}`}
        description="An admin will see your request and your name. You'll get a notification when they decide."
        footer={
          <>
            <Button variant="outline" className="h-11" onClick={() => setRequesting(null)}>
              Cancel
            </Button>
            <Button
              className="h-11"
              disabled={busy !== null || note.length > 300}
              onClick={async () => {
                if (requesting && (await join(requesting, note.trim() || undefined))) setRequesting(null);
              }}
            >
              {busy ? <Spinner aria-hidden /> : null}
              Send request
            </Button>
          </>
        }
      >
        <Field data-invalid={note.length > 300}>
          <FieldLabel htmlFor="join-note">Message to the admins (optional)</FieldLabel>
          <Textarea
            placeholder="Say hello to the admins"
            id="join-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="text-base md:text-sm"
          />
          <FieldDescription>
            {note.length > 300 ? "Keep your message under 300 characters." : `${300 - note.length} characters left`}
          </FieldDescription>
        </Field>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={scanOpen}
        onOpenChange={setScanOpen}
        title="Scan a group invite"
        description="Point your camera at the group's QR code, or type the code under it."
      >
        <QrScanner
          manualLabel="Invite code"
          onResult={async (text) => {
            const code = inviteCodeFrom(text);
            if (!code) throw new Error("That isn't a group invite. Check the code and try again.");
            setScanOpen(false);
            router.push(`${groupsBase}/join/${code}`);
          }}
        />
      </ResponsiveDialog>
    </>
  );
}
