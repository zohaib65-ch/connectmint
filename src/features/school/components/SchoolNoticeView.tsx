"use client";

import { useEffect, useRef, useState } from "react";
import { FileTextIcon, ImageIcon, TriangleAlertIcon } from "lucide-react";
import { formatBytes } from "@/components/forms/file-validation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { OnlineOnly } from "@/components/shared/gating/OnlineOnly";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { SchoolAttachment, SchoolNotice } from "@/lib/api/domains/school/types";
import { newKey, openFile } from "../../common/client";
import { markNoticeReadAction, refreshNoticeAction } from "../actions";
import { fileKind } from "../labels";
import { NoticeBody } from "./NoticeBody";

/** SCH-02: one notice; marked read once per session (skipped offline and sent on the next visit). */
/** Read at click time (event handlers only). */
const nowMs = () => Date.now();

export function SchoolNoticeView({ ctx, notice }: { ctx: { campId: string; base: string; timeZone: string }; notice: SchoolNotice }) {
  const online = useOnline();
  const sent = useRef(false);
  const [attachments, setAttachments] = useState(notice.attachments);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (notice.read || sent.current || !online) return;
    const flag = `school-read:${notice.id}`;
    if (sessionStorage.getItem(flag)) return;
    sent.current = true;
    void markNoticeReadAction({ campId: ctx.campId, noticeId: notice.id, key: newKey() }).then((r) => r.ok && sessionStorage.setItem(flag, "1"));
  }, [ctx.campId, notice.id, notice.read, online]);

  /** An expired link: refetch the notice once for fresh links, then give up with a toast. */
  const download = async (a: SchoolAttachment) => {
    if (new Date(a.urlExpiresAt).getTime() > nowMs()) return openFile(a.url);
    setBusy(a.id);
    const r = await refreshNoticeAction({ campId: ctx.campId, noticeId: notice.id }).catch(() => null);
    setBusy(null);
    const fresh = r?.ok ? r.data.attachments.find((x) => x.id === a.id) : undefined;
    if (r?.ok) setAttachments(r.data.attachments);
    if (fresh && new Date(fresh.urlExpiresAt).getTime() > nowMs()) openFile(fresh.url);
    else toast.add({ title: "This download link expired. Try again.", type: "error" });
  };

  return (
    <article className="flex max-w-[720px] flex-col gap-4">
      <OfflineBanner message="You're offline. Showing the saved copy of this notice. Downloads are off until you reconnect." />
      {notice.urgent ? (
        <Alert className="border-attention bg-attention-soft">
          <TriangleAlertIcon aria-hidden />
          <AlertTitle>Urgent notice</AlertTitle>
          <AlertDescription className="text-foreground">Read this today. It may change plans for your family.</AlertDescription>
        </Alert>
      ) : null}
      {notice.official ? (
        <Badge variant="outline" className="border-brand text-brand">
          Official
        </Badge>
      ) : null}
      <MetaList
        items={[
          { label: "Published", value: <DateText value={notice.publishedAt} format="datetime" timeZone={ctx.timeZone} /> },
          ...(notice.updatedAt ? [{ label: "Updated", value: <DateText value={notice.updatedAt} format="datetime" timeZone={ctx.timeZone} /> }] : []),
          { label: "From", value: `${notice.author.name}, ${notice.author.roleLabel}` },
          { label: "Audience", value: notice.audienceLabel },
        ]}
      />
      <NoticeBody html={notice.body} />
      {attachments.length ? (
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-primary">Attachments</h2>
          <ItemGroup className="gap-2">
            {attachments.map((a) => (
              <Item key={a.id} variant="outline" className="flex-wrap bg-card">
                <ItemMedia variant="icon">{a.contentType.startsWith("image/") ? <ImageIcon aria-hidden /> : <FileTextIcon aria-hidden />}</ItemMedia>
                <ItemContent className="min-w-0">
                  <ItemTitle className="break-all">{a.name}</ItemTitle>
                  <ItemDescription className="tabular-nums">
                    {fileKind(a.contentType)} · {formatBytes(a.size)}
                  </ItemDescription>
                </ItemContent>
                <ItemActions className="w-full sm:w-auto">
                  <OnlineOnly reason="Connect to download attachments.">
                    <Button variant="outline" className="w-full sm:w-auto" onClick={() => download(a)} disabled={busy === a.id}>
                      {busy === a.id ? "Getting a new link…" : "Download"}
                    </Button>
                  </OnlineOnly>
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        </section>
      ) : null}
      <div>
        <ButtonLink href={`${ctx.base}/school`} variant="outline">
          Back to notices
        </ButtonLink>
      </div>
    </article>
  );
}
