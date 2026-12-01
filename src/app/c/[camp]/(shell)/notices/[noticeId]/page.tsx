import type { Metadata } from "next";
import { FileTextIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { EventCard } from "@/components/shared/feeds/EventCard";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { getNotice } from "@/features/home/api";
import { NoticeBody } from "@/features/home/components/NoticeBody";
import { AttachmentDownload, CopyLinkButton, MarkNoticeRead } from "@/features/home/components/NoticeClientBits";
import { NoticeRsvp } from "@/features/home/components/NoticeRsvp";
import { noticeStyle } from "@/features/home/components/notice-style";
import { RetryError } from "@/features/home/components/RetryError";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notice" };

const size = (bytes: number) =>
  bytes >= 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1000))} KB`;

/** HOME-02 — notice detail. */
export default function NoticePage({ params }: { params: Promise<{ camp: string; noticeId: string }> }) {
  return (
    <SectionGate params={params} section="home">
      {async ({ camp }) => {
        const { noticeId } = await params;
        const base = `/c/${camp.slug}`;
        const result = await getNotice(camp.campId, noticeId);
        if (!result.ok) {
          if (result.problem.status === 404 || result.problem.status === 403)
            return (
              <div className="mx-auto max-w-[720px]">
                <PageHeader title="Notice" breadcrumbs={[{ label: "Home", href: `${base}/home` }, { label: "Notice" }]} />
                <PermissionDenied
                  reason="This notice isn't available to you. It may have been withdrawn or sent to a different group."
                  backHref={`${base}/home`}
                  backLabel="Go to Home"
                />
              </div>
            );
          return (
            <div className="mx-auto max-w-[720px]">
              <PageHeader title="Notice" breadcrumbs={[{ label: "Home", href: `${base}/home` }, { label: "Notice" }]} />
              <RetryError title="We couldn't load this notice. Try again." requestId={result.problem.requestId} />
            </div>
          );
        }
        const n = result.data;
        const style = noticeStyle[n.kind];
        const Icon = style.icon;
        const tz = camp.timeZone;
        return (
          <article className="mx-auto max-w-[720px] space-y-6">
            <OfflineBanner />
            <MarkNoticeRead campId={camp.campId} noticeId={n.id} unread={!n.readAt} />
            <PageHeader
              title={n.title}
              breadcrumbs={[{ label: "Home", href: `${base}/home` }, { label: "Notice" }]}
              actions={<CopyLinkButton />}
            />
            {style.label ? (
              <p className={cn("flex items-center gap-2 rounded-card px-4 py-3 font-medium", style.surface)}>
                <Icon aria-hidden className={cn("size-5", style.iconClass)} />
                {style.label}
              </p>
            ) : null}
            <MetaList
              items={[
                { label: "From", value: `${n.author.name}, ${n.author.roleLabel}` },
                { label: "Posted", value: <DateText value={n.publishedAt} format="datetime" timeZone={tz} /> },
                ...(n.expiresAt ? [{ label: "Expires", value: <DateText value={n.expiresAt} format="datetime" timeZone={tz} /> }] : []),
              ]}
            />
            <NoticeBody body={n.body} />
            {n.attachments.length ? (
              <section aria-labelledby="attachments-title" className="space-y-2">
                <h2 id="attachments-title" className="text-base">
                  Attachments
                </h2>
                <ItemGroup className="gap-2">
                  {n.attachments.map((a) => (
                    <Item key={a.id} variant="outline" size="sm">
                      <ItemMedia variant="icon">
                        <FileTextIcon aria-hidden />
                      </ItemMedia>
                      <ItemContent>
                        <ItemTitle>{a.name}</ItemTitle>
                        <ItemDescription>{size(a.size)}</ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <AttachmentDownload url={a.url} name={a.name} />
                      </ItemActions>
                    </Item>
                  ))}
                </ItemGroup>
              </section>
            ) : null}
            {n.event ? (
              <section aria-labelledby="event-title" className="space-y-2">
                <h2 id="event-title" className="text-base">
                  Linked event
                </h2>
                <EventCard
                  variant="compact"
                  timeZone={tz}
                  href={`${base}/events`}
                  event={{
                    id: n.event.id,
                    title: n.event.title,
                    startsAt: n.event.startsAt,
                    endsAt: n.event.endsAt,
                    venue: n.event.venue,
                    going: n.event.going,
                    capacity: n.event.capacity,
                    status: "published",
                  }}
                />
                <ButtonLink href={`${base}/events`} variant="outline" className="h-11">
                  Open event
                </ButtonLink>
              </section>
            ) : null}
            {n.rsvp?.enabled ? <NoticeRsvp campId={camp.campId} noticeId={n.id} initial={n.rsvp} timeZone={tz} /> : null}
          </article>
        );
      }}
    </SectionGate>
  );
}
