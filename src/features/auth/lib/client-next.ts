const LOOPING = ["/login", "/register", "/verify", "/forgot-password", "/reset-password"];

/** Client copy of rule 1 (the server re-checks every next it receives). */
export function safeClientNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  const path = next.split(/[?#]/)[0] ?? "";
  return LOOPING.some((p) => path === p || path.startsWith(`${p}/`)) ? null : next;
}
