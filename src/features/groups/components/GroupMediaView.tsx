"use client";

import { useState } from "react";
import Image from "next/image";
import { DownloadIcon, FileIcon, ImageIcon, LinkIcon, MoreHorizontalIcon, PlayIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { NavTabs } from "@/components/shared/data/NavTabs";
import { DateText } from "@/components/shared/display/DateText";
import { MediaViewer } from "@/components/shared/feeds/MediaViewer";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { GroupMedia } from "@/lib/api/domains/groups/types";
import { ChatReportDialog } from "../../messaging/components/ChatReportDialog";
import { formatBytes } from "../../messaging/labels";
import { removeMediaAction, reportGroupContentAction } from "../actions";

type Kind = "media" | "files" | "links";

/** GRP-05: everything shared in the group, by type. */
export function GroupMediaView({ campId, groupId, href, timeZone, kind, items: initial }: { campId: string; groupId: string; href: string; timeZone: string; kind: Kind; items: GroupMedia[] }) {
  const online = useOnline();
  const [items, setItems] = useState(initial);
  const [viewer, setViewer] = useState<number | null>(null);
  const [removing, setRemoving] = useState<GroupMedia | null>(null);
  const [reporting, setReporting] = useState<GroupMedia | null>(null);
  const visual = items.filter((i) => i.kind === "image" || i.kind === "video");

  const menu = (m: GroupMedia) => (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label={`Actions for ${m.title ?? m.name}`} disabled={!online} />}>
        <MoreHorizontalIcon aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => setReporting(m)}>Report</DropdownMenuItem>
        {m.canRemove ? (
          <DropdownMenuItem variant="destructive" onClick={() => setRemoving(m)}>
            Remove
          </DropdownMenuItem>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const empty = {
    media: { icon: ImageIcon, title: "No photos or videos yet", description: "Photos and videos shared in the chat show here." },
    files: { icon: FileIcon, title: "No files yet", description: "Documents shared in the chat show here." },
    links: { icon: LinkIcon, title: "No links yet", description: "Links shared in the chat show here." },
  }[kind];

  return (
    <div className="space-y-4">
      <OfflineBanner message="You're offline. Showing what was saved. Downloads need a connection." />
      <NavTabs
        label="Shared content"
        active={kind}
        scroll={false}
        tabs={[
          { id: "media", label: "Media", href },
          { id: "files", label: "Files", href: `${href}?kind=files` },
          { id: "links", label: "Links", href: `${href}?kind=links` },
        ]}
      />
      {items.length === 0 ? (
        <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />
      ) : kind === "media" ? (
        <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-6" aria-label="Photos and videos">
          {visual.map((m, i) => (
            <li key={m.id} className="relative">
              <Button variant="ghost" className="aspect-square h-auto w-full overflow-hidden rounded-control p-0" onClick={() => setViewer(i)} aria-label={`${m.kind === "video" ? "Video" : "Photo"} from ${m.author.name}`}>
                <Image src={m.url} alt="" width={240} height={240} unoptimized className="size-full object-cover" />
                {m.kind === "video" ? (
                  <span className="absolute inset-0 flex items-center justify-center bg-foreground/20">
                    <PlayIcon aria-hidden className="size-8 text-background" />
                  </span>
                ) : null}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <ItemGroup className="divide-y rounded-card border bg-card">
          {items.map((m) => (
            <Item key={m.id}>
              <ItemMedia variant="icon">{m.kind === "link" ? <LinkIcon aria-hidden /> : <FileIcon aria-hidden />}</ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full">
                  <span className="truncate">{m.kind === "link" ? (m.title ?? m.url) : m.name}</span>
                </ItemTitle>
                <ItemDescription>
                  {m.kind === "link" ? (m.domain ?? m.url) : m.size ? formatBytes(m.size) : ""} · {m.author.name} · <DateText value={m.sentAt} format="relative" timeZone={timeZone} />
                  {m.kind === "file" && !m.downloadable ? " · Can't be downloaded (still being checked)" : ""}
                </ItemDescription>
              </ItemContent>
              <ItemActions>
                {m.kind === "link" ? (
                  <ButtonLink href={m.url} target="_blank" rel="noopener noreferrer" variant="outline" className="h-11">
                    Open
                  </ButtonLink>
                ) : (
                  <ButtonLink href={m.url} download={m.name} variant="outline" size="icon" className="size-11" aria-label={`Download ${m.name}`} aria-disabled={!m.downloadable || !online} tabIndex={!m.downloadable || !online ? -1 : undefined} onClick={(e) => (!m.downloadable || !online) && e.preventDefault()}>
                    <DownloadIcon aria-hidden />
                  </ButtonLink>
                )}
                {menu(m)}
              </ItemActions>
            </Item>
          ))}
        </ItemGroup>
      )}
      {kind === "media" ? (
        <MediaViewer
          items={visual.map((m) => ({ id: m.id, kind: m.kind as "image" | "video", src: m.url, alt: `Shared by ${m.author.name}`, downloadUrl: m.url }))}
          open={viewer !== null}
          onOpenChange={(o) => !o && setViewer(null)}
          index={viewer ?? 0}
          onIndexChange={setViewer}
          downloadable={online}
        />
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove this from the group?"
        description="It's removed from the chat too. Members see “Removed by a moderator” if you aren't the sender."
        confirmLabel="Remove"
        tone="destructive"
        onConfirm={async () => {
          const r = await removeMediaAction({ campId, groupId, mediaId: removing!.id });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't remove it.", type: "error" });
            return false;
          }
          setItems((cur) => cur.filter((x) => x.id !== removing!.id));
          toast.add({ title: "Removed", type: "success" });
          setRemoving(null);
        }}
      />
      <ChatReportDialog
        open={reporting !== null}
        onOpenChange={(o) => !o && setReporting(null)}
        subject={reporting?.kind === "link" ? "link" : "file"}
        allowContext
        onSubmit={async (values) => {
          const r = await reportGroupContentAction({ campId, groupId, messageId: reporting!.messageId, category: values.category, details: values.details || undefined, includeContext: values.includeContext });
          if (!r.ok) {
            toast.add({ title: r.problem.detail ?? "Couldn't send the report.", type: "error" });
            return false;
          }
          toast.add({ title: values.category === "safety" ? "Report sent to the camp's safeguarding team." : "Report sent to the group's moderators.", type: "success" });
          return true;
        }}
      />
    </div>
  );
}
