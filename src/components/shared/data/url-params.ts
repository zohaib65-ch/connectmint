// Builds hrefs that change one or more search params while keeping the rest.

export function hrefWith(pathname: string, current: URLSearchParams | null, changes: Record<string, string | null>): string {
  const params = new URLSearchParams(current?.toString() ?? "");
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** "createdAt" → "-createdAt" → "createdAt". A new column starts ascending. */
export function nextSort(current: string | undefined, columnId: string): string {
  if (current === columnId) return `-${columnId}`;
  return columnId;
}

export function sortState(current: string | undefined, columnId: string): "ascending" | "descending" | "none" {
  if (current === columnId) return "ascending";
  if (current === `-${columnId}`) return "descending";
  return "none";
}

/** Page numbers to show, with null for a gap: 1 … 4 5 6 … 12. */
export function pageWindow(page: number, pageCount: number): (number | null)[] {
  const pages = new Set([1, pageCount, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pageCount));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - (sorted[i - 1] ?? p) > 1) out.push(null);
    out.push(p);
  });
  return out;
}
