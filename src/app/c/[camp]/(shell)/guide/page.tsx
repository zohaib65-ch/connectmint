import { mainSideGrid } from "@/components/shared/layout-classes";
import type { Metadata } from "next";
import { BookOpenIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionGate } from "@/components/layout/SectionGate";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { ErrorState } from "@/components/shared/states/ErrorState";
import { PageState } from "@/components/shared/states/PageState";
import { getEmergencyContacts, getGuideIndex, PAGE_SIZE } from "@/features/guide/api";
import { GuideContactsCard } from "@/features/guide/components/GuideContactsCard";
import { GuideCategoryFilter } from "@/features/guide/components/GuideCategoryFilter";
import { GuideMapEntry } from "@/features/guide/components/GuideMapEntry";
import { GuideSearch } from "@/features/guide/components/GuideSearch";
import { guideIndexHref, isGuideCategory } from "@/features/guide/labels";
import { sectionById } from "@/lib/permissions/sections";

export const metadata: Metadata = { title: sectionById("guide").title };

type Search = { q?: string | string[]; category?: string | string[]; page?: string | string[] };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** GDE-01: Camp Guide index and search. */
export default function GuidePage({ params, searchParams }: { params: Promise<{ camp: string }>; searchParams: Promise<Search> }) {
  return (
    <SectionGate params={params} section="guide">
      {async ({ camp, access }) => {
        const base = `/c/${camp.slug}`;
        const sp = await searchParams;
        const rawQ = one(sp.q).trim().slice(0, 100);
        const q = rawQ.length >= 2 ? rawQ : "";
        const rawCategory = one(sp.category);
        const category = isGuideCategory(rawCategory) ? rawCategory : undefined;
        const page = Math.max(Number.parseInt(one(sp.page), 10) || 1, 1);
        const [result, contacts] = await Promise.all([
          getGuideIndex(camp.campId, {
            q: q || undefined,
            category,
            cursor: page > 1 ? String((page - 1) * PAGE_SIZE) : undefined,
          }),
          getEmergencyContacts(camp.campId),
        ]);
        const canManage = access.permissions.some((p) => p.key === "content.manage");
        return (
          <>
            <PageHeader title="Camp Guide" description="How your camp works, who to call and where things are." />
            {!result.ok && result.problem.status >= 500 ? (
              <ErrorState
                description="We couldn't load the Camp Guide. Check your connection and try again."
                requestId={result.problem.requestId}
              />
            ) : (
              <PageState
                result={result}
                isEmpty={(d) => d.categories.every((c) => c.count === 0)}
                empty={
                  <EmptyState
                    icon={BookOpenIcon}
                    title="Your Camp Guide is empty"
                    description="Your camp hasn't published any guide articles yet. Policies, contacts and FAQs will appear here."
                    action={
                      canManage ? (
                        <ButtonLink href={`${base}/admin/content`} className="h-11">
                          Add guide content
                        </ButtonLink>
                      ) : undefined
                    }
                  />
                }
              >
                {({ categories, articles, map }) => {
                  const pages = Math.max(Math.ceil(articles.total / PAGE_SIZE), 1);
                  const pagination =
                    pages > 1 ? (
                      <nav aria-label="Pages" className="flex items-center justify-between gap-2">
                        {page > 1 ? (
                          <ButtonLink variant="outline" className="h-11" href={guideIndexHref(base, { q, category, page: page - 1 })}>
                            Previous
                          </ButtonLink>
                        ) : (
                          <span />
                        )}
                        <span className="text-sm text-muted-foreground">
                          Page {page} of {pages}
                        </span>
                        {articles.nextCursor ? (
                          <ButtonLink variant="outline" className="h-11" href={guideIndexHref(base, { q, category, page: page + 1 })}>
                            Next
                          </ButtonLink>
                        ) : (
                          <span />
                        )}
                      </nav>
                    ) : null;
                  return (
                    <div className={mainSideGrid}>
                      <div className="flex min-w-0 flex-col gap-4">
                        <GuideCategoryFilter categories={categories} current={category ?? "all"} q={q || undefined} base={base} />
                        <div className="lg:hidden">
                          <GuideMapEntry map={map} base={base} />
                        </div>
                        <GuideSearch
                          key={category ?? "all"}
                          base={base}
                          q={q}
                          category={category}
                          total={articles.total}
                          articles={articles.items}
                          pagination={pagination}
                        />
                      </div>
                      <aside className="flex flex-col gap-4" aria-label="Guide shortcuts">
                        <div className="hidden lg:block">
                          <GuideMapEntry map={map} base={base} />
                        </div>
                        <GuideContactsCard contacts={contacts} allHref={guideIndexHref(base, { category: "contacts" })} />
                      </aside>
                    </div>
                  );
                }}
              </PageState>
            )}
          </>
        );
      }}
    </SectionGate>
  );
}
