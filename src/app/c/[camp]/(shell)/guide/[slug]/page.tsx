import { mainSideGrid } from "@/components/shared/layout-classes";
import type { Metadata } from "next";
import { FileQuestionIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { MetaList, type MetaItem } from "@/components/shared/display/MetaList";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmergencyContactsNote } from "@/components/shared/safety/EmergencyContactsNote";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { getGuideArticle } from "@/features/guide/api";
import { ArticleBody } from "@/features/guide/components/ArticleBody";
import { ContactList } from "@/features/guide/components/ContactList";
import { CopyLinkButton } from "@/features/guide/components/CopyLinkButton";
import { FaqList } from "@/features/guide/components/FaqList";
import { GuideArticleList } from "@/features/guide/components/GuideArticleRow";
import { GuideMapEntry } from "@/features/guide/components/GuideMapEntry";
import { categoryLabel, formatLocalDate, guideIndexHref, usesRevisedDate } from "@/features/guide/labels";
import type { GuideArticle } from "@/lib/api/domains/guide/types";
import { localDateInZone } from "@/lib/format/date";

export const metadata: Metadata = { title: "Camp Guide" };

function metaItems(a: GuideArticle, today: string) {
  const items: MetaItem[] = [{ label: "Category", value: categoryLabel(a.category) }];
  if (usesRevisedDate(a.category) && a.revisedOn) items.push({ label: "Revised", value: formatLocalDate(a.revisedOn) });
  else items.push({ label: "Updated", value: formatLocalDate(a.updatedAt) });
  if (a.effectiveFrom && a.effectiveFrom > today) {
    items.push({
      label: "Takes effect",
      value: (
        <span className="flex flex-wrap items-center gap-2">
          {formatLocalDate(a.effectiveFrom)} <StatusBadge status="scheduled" label="Upcoming" size="sm" />
        </span>
      ),
    });
  }
  if (a.category === "policies" && a.revision) items.push({ label: "Revision", value: String(a.revision) });
  return items;
}

/** GDE-02: guide article, policy or contact page. */
export default function GuideArticlePage({ params }: { params: Promise<{ camp: string; slug: string }> }) {
  return (
    <SectionGate params={params} section="guide">
      {async ({ camp }) => {
        const base = `/c/${camp.slug}`;
        const { slug } = await params;
        const back = guideIndexHref(base, {});
        const result = await getGuideArticle(camp.campId, slug);
        const backButton = (
          <ButtonLink href={back} variant="outline" className="h-11">
            Back to Camp Guide
          </ButtonLink>
        );
        if (!result.ok) {
          const { problem } = result;
          return (
            <>
              <PageHeader title="Camp Guide" breadcrumbs={[{ label: "Camp Guide", href: back }]} />
              {problem.status === 403 ? (
                <PermissionDenied
                  reason="This page is for a different group of members. Ask your camp admin if you think you should see it."
                  backHref={back}
                  backLabel="Back to Camp Guide"
                />
              ) : problem.status === 404 ? (
                <PermissionDenied variant="tenant" backHref={back} backLabel="Back to Camp Guide" />
              ) : (
                <ErrorState description="We couldn't load this page. Try again in a moment." requestId={problem.requestId} />
              )}
            </>
          );
        }
        const { article, map } = result.data;
        const indexForCategory = guideIndexHref(base, { category: article.category });
        const empty = !article.blocks.length && !article.contacts?.length && !article.faqs?.length && article.slug !== "emergency-contacts";
        const meta = <MetaList items={metaItems(article, localDateInZone(new Date(), camp.timeZone))} />;
        const answers = Object.fromEntries(
          (article.faqs ?? []).map((f) => [f.id, <ArticleBody key={f.id} blocks={f.answer} base={base} />]),
        );
        return (
          <>
            <PageHeader
              title={article.title}
              breadcrumbs={[
                { label: "Camp Guide", href: back },
                { label: categoryLabel(article.category), href: indexForCategory },
              ]}
              actions={<CopyLinkButton />}
            />
            <div className={mainSideGrid}>
              <div className="flex min-w-0 flex-col gap-6">
                <div className="lg:hidden">{meta}</div>
                {empty ? (
                  <EmptyState
                    icon={FileQuestionIcon}
                    title="This page has no content yet"
                    description="Your camp admin is still writing it. Check back later."
                    action={backButton}
                  />
                ) : (
                  <>
                    {article.blocks.length ? <ArticleBody blocks={article.blocks} base={base} /> : null}
                    {article.slug === "emergency-contacts" && !article.contacts?.length ? <EmergencyContactsNote /> : null}
                    {article.contacts?.length ? <ContactList contacts={article.contacts} /> : null}
                    {article.faqs?.length ? <FaqList faqs={article.faqs} answers={answers} /> : null}
                  </>
                )}
                {article.showMapLink ? <GuideMapEntry map={map} base={base} /> : null}
              </div>
              <aside className="flex flex-col gap-6 lg:sticky lg:top-6 lg:self-start" aria-label="About this page">
                <div className="hidden lg:block">{meta}</div>
                {article.related.length ? (
                  <section aria-labelledby="related-title" className="flex flex-col gap-3">
                    <h2 id="related-title" className="text-lg">
                      Related
                    </h2>
                    <GuideArticleList articles={article.related} base={base} label="Related articles" />
                  </section>
                ) : null}
              </aside>
            </div>
          </>
        );
      }}
    </SectionGate>
  );
}
