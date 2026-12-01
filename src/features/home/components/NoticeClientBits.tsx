"use client";

import { LinkIcon } from "lucide-react";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import { markNoticeReadAction } from "../actions";

/** Marks the notice read once per session if it was unread (silent). */
export function MarkNoticeRead({ campId, noticeId, unread }: { campId: string; noticeId: string; unread: boolean }) {
  useEffect(() => {
    if (!unread) return;
    const key = `notice-read:${noticeId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // storage blocked: still mark it read
    }
    void markNoticeReadAction(campId, noticeId);
  }, [campId, noticeId, unread]);
  return null;
}

export function CopyLinkButton() {
  return (
    <Button
      variant="outline"
      className="h-11"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          toast.add({ title: "Link copied", type: "success" });
        } catch {
          toast.add({ title: "Link not copied", description: "Copy it from the address bar instead.", type: "error" });
        }
      }}
    >
      <LinkIcon aria-hidden />
      Copy link
    </Button>
  );
}

/** Attachment download: disabled offline (attachments aren't cached). */
export function AttachmentDownload({ url, name }: { url: string; name: string }) {
  const online = useOnline();
  if (!online) return <span className="text-sm text-muted-foreground">Connect to download.</span>;
  return (
    <a
      href={url}
      download={name}
      target="_blank"
      rel="noreferrer"
      className="inline-flex h-11 items-center rounded-control border px-4 text-sm font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      Download<span className="sr-only"> {name}</span>
    </a>
  );
}
