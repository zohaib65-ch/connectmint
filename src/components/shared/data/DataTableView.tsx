"use client";

// Responsive data list: Table at md and up, Item rows on phones. Sort and page live in the URL.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { Item, ItemGroup } from "@/components/ui/item";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { hrefWith, nextSort, pageWindow, sortState } from "./url-params";

export type DataColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  sortable?: boolean;
  align?: "start" | "end" | "center";
};

export type DataTableViewProps<T> = {
  columns: DataColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  mobileRow: (row: T) => ReactNode;
  page: number;
  pageSize: number;
  total: number;
  sort?: string;
  basePath?: string;
  empty?: ReactNode;
  caption?: string;
};

const alignClass = { start: "text-left", end: "text-right", center: "text-center" } as const;

export function DataTableView<T>({
  columns,
  rows,
  getRowId,
  mobileRow,
  page,
  pageSize,
  total,
  sort,
  basePath,
  empty,
  caption,
}: DataTableViewProps<T>) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const path = basePath ?? pathname ?? "";
  const pageCount = Math.max(1, Math.ceil(total / pageSize));

  if (rows.length === 0) return <>{empty}</>;

  return (
    <div className="flex flex-col gap-4">
      <div className="hidden md:block">
        <ScrollArea className="w-full rounded-card border bg-card shadow-card">
          <Table>
            {caption ? <caption className="sr-only">{caption}</caption> : null}
            <TableHeader>
              <TableRow>
                {columns.map((col) => {
                  const state = sortState(sort, col.id);
                  const align = alignClass[col.align ?? "start"];
                  return (
                    <TableHead key={col.id} aria-sort={col.sortable ? state : undefined} className={align}>
                      {col.sortable ? (
                        <Link
                          href={hrefWith(path, searchParams, { sort: nextSort(sort, col.id), page: null })}
                          scroll={false}
                          className={cn(
                            "inline-flex min-h-11 items-center gap-1 rounded-control px-1 font-medium hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                            col.align === "end" && "flex-row-reverse",
                          )}
                        >
                          {col.header}
                          {state === "ascending" ? (
                            <ArrowUpIcon aria-hidden className="size-3.5" />
                          ) : state === "descending" ? (
                            <ArrowDownIcon aria-hidden className="size-3.5" />
                          ) : (
                            <ArrowUpDownIcon aria-hidden className="size-3.5 text-muted-foreground" />
                          )}
                        </Link>
                      ) : (
                        col.header
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={getRowId(row)}>
                  {columns.map((col) => (
                    <TableCell key={col.id} className={alignClass[col.align ?? "start"]}>
                      {col.cell(row)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>

      <ItemGroup className="gap-2 md:hidden">
        {rows.map((row) => (
          <Item key={getRowId(row)} variant="outline" size="sm" className="rounded-card bg-card">
            {mobileRow(row)}
          </Item>
        ))}
      </ItemGroup>

      {pageCount > 1 ? (
        <Pagination aria-label="Pages">
          <PaginationContent>
            <PaginationItem>
              {page > 1 ? (
                <ButtonLink variant="ghost" className="min-h-11" href={hrefWith(path, searchParams, { page: String(page - 1) })}>
                  <ChevronLeftIcon aria-hidden />
                  Previous
                </ButtonLink>
              ) : null}
            </PaginationItem>
            {pageWindow(page, pageCount).map((p, i) => (
              <PaginationItem key={p ?? `gap-${i}`}>
                {p === null ? (
                  <PaginationEllipsis />
                ) : (
                  <ButtonLink
                    variant={p === page ? "outline" : "ghost"}
                    className="size-11 tabular"
                    aria-current={p === page ? "page" : undefined}
                    aria-label={`Page ${p}`}
                    href={hrefWith(path, searchParams, { page: String(p) })}
                  >
                    {p}
                  </ButtonLink>
                )}
              </PaginationItem>
            ))}
            <PaginationItem>
              {page < pageCount ? (
                <ButtonLink variant="ghost" className="min-h-11" href={hrefWith(path, searchParams, { page: String(page + 1) })}>
                  Next
                  <ChevronRightIcon aria-hidden />
                </ButtonLink>
              ) : null}
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      ) : null}
    </div>
  );
}
