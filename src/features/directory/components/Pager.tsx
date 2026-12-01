"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { hrefWith, pageWindow } from "@/components/shared/data/url-params";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination";

/** `?page=` pagination for Item lists (DataTableView has its own). */
export function Pager({ page, pageSize, total }: { page: number; pageSize: number; total: number }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const count = Math.max(1, Math.ceil(total / pageSize));
  if (count <= 1) return null;
  const href = (p: number) => hrefWith(pathname, params, { page: p === 1 ? null : String(p) });
  return (
    <Pagination aria-label="Pages" className="mt-4">
      <PaginationContent>
        <PaginationItem>
          {page > 1 ? (
            <ButtonLink variant="ghost" className="min-h-11" href={href(page - 1)}>
              <ChevronLeftIcon aria-hidden />
              Previous
            </ButtonLink>
          ) : null}
        </PaginationItem>
        {pageWindow(page, count).map((p, i) => (
          <PaginationItem key={p ?? `gap-${i}`}>
            {p === null ? (
              <PaginationEllipsis />
            ) : (
              <ButtonLink
                variant={p === page ? "outline" : "ghost"}
                className="size-11 tabular"
                aria-current={p === page ? "page" : undefined}
                aria-label={`Page ${p}`}
                href={href(p)}
              >
                {p}
              </ButtonLink>
            )}
          </PaginationItem>
        ))}
        <PaginationItem>
          {page < count ? (
            <ButtonLink variant="ghost" className="min-h-11" href={href(page + 1)}>
              Next
              <ChevronRightIcon aria-hidden />
            </ButtonLink>
          ) : null}
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
