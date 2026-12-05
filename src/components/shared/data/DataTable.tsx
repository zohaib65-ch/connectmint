"use client";

// DataTable: the one table component. Screens pass `columns` and `rows`; sorting (URL or in-memory), pagination,
// the empty and loading states, an optional total row and the phone layout (Item rows) all live here.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowDownIcon, ArrowUpIcon, ArrowUpDownIcon, ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { MetaList } from "@/components/shared/display/MetaList";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/components/ui/pagination";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { hrefWith, nextSort, pageWindow, sortState } from "./url-params";

export type DataColumn<T> = {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  align?: "start" | "end" | "center";
  /** URL sort uses the column id; in-memory sort needs `sortValue`. */
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  className?: string;
  /** Left out of the default phone row. */
  hideOnMobile?: boolean;
};

export type DataTableProps<T> = {
  columns: DataColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Phone layout. Default: first column as the title, the rest as label/value pairs. */
  mobileRow?: (row: T) => ReactNode;
  /** "items" (default) swaps to Item rows below md; "table" keeps a scrolling table (matrices). */
  mobile?: "items" | "table";
  /** URL pagination. Leave out to show every row. */
  page?: number;
  pageSize?: number;
  total?: number;
  /** "url" (default) keeps `?sort=` in the address; "client" sorts in memory with each column's `sortValue`. */
  sortMode?: "url" | "client";
  sort?: string;
  basePath?: string;
  /** Cells for a total row, by column id. */
  footer?: Partial<Record<string, ReactNode>>;
  loading?: boolean;
  loadingRows?: number;
  empty?: ReactNode;
  caption?: string;
  rowClassName?: (row: T) => string | undefined;
  /** Whole-row navigation (the first cell should also hold a real link). */
  onRowClick?: (row: T) => void;
  /** Drop the card frame (when the table sits inside a card already). */
  bare?: boolean;
};

const alignClass = { start: "text-left", end: "text-right", center: "text-center" } as const;

function SortIcon({ state }: { state: "ascending" | "descending" | "none" }) {
  if (state === "ascending") return <ArrowUpIcon aria-hidden className="size-3.5" />;
  if (state === "descending") return <ArrowDownIcon aria-hidden className="size-3.5" />;
  return <ArrowUpDownIcon aria-hidden className="size-3.5 text-muted-foreground" />;
}

const sortClass = "inline-flex min-h-11 items-center gap-1 rounded-control px-1 font-medium hover:bg-muted";

export function DataTable<T>(p: DataTableProps<T>) {
  const { columns, rows, getRowId, mobile = "items", sortMode = "url", loadingRows = 5 } = p;
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const path = p.basePath ?? pathname ?? "";
  const [localSort, setLocalSort] = useState<string | undefined>(p.sort);
  const sort = sortMode === "client" ? localSort : p.sort;

  const sorted = useMemo(() => {
    if (sortMode !== "client" || !localSort) return rows;
    const desc = localSort.startsWith("-");
    const col = columns.find((c) => c.id === localSort.replace(/^-/, ""));
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
      return desc ? -r : r;
    });
  }, [rows, columns, sortMode, localSort]);

  if (!p.loading && rows.length === 0) return <>{p.empty}</>;

  const pageCount = p.page && p.pageSize && p.total ? Math.max(1, Math.ceil(p.total / p.pageSize)) : 1;
  const page = p.page ?? 1;

  const header = (col: DataColumn<T>) => {
    const state = sortState(sort, col.id);
    if (!col.sortable) return col.header;
    const label = (
      <>
        {col.header}
        <SortIcon state={state} />
      </>
    );
    return sortMode === "client" ? (
      <Button
        type="button"
        variant="ghost"
        className={cn(sortClass, "h-auto", col.align === "end" && "flex-row-reverse")}
        onClick={() => setLocalSort(nextSort(localSort, col.id))}
      >
        {label}
      </Button>
    ) : (
      <Link
        href={hrefWith(path, searchParams, { sort: nextSort(sort, col.id), page: null })}
        scroll={false}
        className={cn(sortClass, "focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none", col.align === "end" && "flex-row-reverse")}
      >
        {label}
      </Link>
    );
  };

  const table = (
    <Table>
      {p.caption ? <caption className="sr-only">{p.caption}</caption> : null}
      <TableHeader>
        <TableRow>
          {columns.map((col) => (
            <TableHead
              key={col.id}
              aria-sort={col.sortable ? sortState(sort, col.id) : undefined}
              className={cn(alignClass[col.align ?? "start"], col.className)}
            >
              {header(col)}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {p.loading
          ? Array.from({ length: loadingRows }, (_, i) => (
              <TableRow key={`loading-${i}`}>
                {columns.map((col) => (
                  <TableCell key={col.id}>
                    <Skeleton className="h-4 w-full max-w-32" />
                  </TableCell>
                ))}
              </TableRow>
            ))
          : sorted.map((row) => (
              <TableRow
                key={getRowId(row)}
                className={cn(p.onRowClick && "cursor-pointer", p.rowClassName?.(row))}
                onClick={p.onRowClick ? () => p.onRowClick?.(row) : undefined}
              >
                {columns.map((col) => (
                  <TableCell key={col.id} className={cn(alignClass[col.align ?? "start"], col.className)}>
                    {col.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
      </TableBody>
      {p.footer && !p.loading ? (
        <TableFooter>
          <TableRow className="hover:bg-transparent">
            {columns.map((col) => (
              <TableCell key={col.id} className={cn("font-semibold", alignClass[col.align ?? "start"])}>
                {p.footer?.[col.id] ?? null}
              </TableCell>
            ))}
          </TableRow>
        </TableFooter>
      ) : null}
    </Table>
  );

  const frame = p.bare ? "w-full" : "w-full rounded-card border bg-card shadow-card";
  const [first, ...rest] = columns.filter((c) => !c.hideOnMobile);
  const defaultMobile = (row: T) => (
    <ItemContent>
      {first ? <ItemTitle className="w-full">{first.cell(row)}</ItemTitle> : null}
      <MetaList items={rest.map((c) => ({ label: typeof c.header === "string" ? c.header : c.id, value: c.cell(row) }))} />
    </ItemContent>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className={mobile === "items" ? "hidden md:block" : undefined}>
        <ScrollArea className={frame}>
          {table}
          <ScrollBar orientation="horizontal" />
        </ScrollArea>
      </div>

      {mobile === "items" ? (
        <ItemGroup className="gap-2 md:hidden" aria-busy={p.loading || undefined}>
          {p.loading
            ? Array.from({ length: loadingRows }, (_, i) => <Skeleton key={i} className="h-20 w-full rounded-card" />)
            : sorted.map((row) => (
                <Item key={getRowId(row)} variant="outline" size="sm" className={cn("rounded-card bg-card", p.rowClassName?.(row))}>
                  {(p.mobileRow ?? defaultMobile)(row)}
                </Item>
              ))}
          {p.footer && !p.loading ? (
            <Item variant="muted" size="sm" className="rounded-card">
              <ItemContent>
                <MetaList
                  items={columns
                    .filter((c) => p.footer?.[c.id] != null)
                    .map((c) => ({ label: typeof c.header === "string" ? c.header : c.id, value: p.footer?.[c.id] }))}
                />
              </ItemContent>
            </Item>
          ) : null}
        </ItemGroup>
      ) : null}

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
            {pageWindow(page, pageCount).map((n, i) => (
              <PaginationItem key={n ?? `gap-${i}`}>
                {n === null ? (
                  <PaginationEllipsis />
                ) : (
                  <ButtonLink
                    variant={n === page ? "outline" : "ghost"}
                    className="size-11 tabular"
                    aria-current={n === page ? "page" : undefined}
                    aria-label={`Page ${n}`}
                    href={hrefWith(path, searchParams, { page: String(n) })}
                  >
                    {n}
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
