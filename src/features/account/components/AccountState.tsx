import type { ReactNode } from "react";
import type { Result } from "@/lib/api/problem";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { RetryError } from "./RetryError";

/** PageState with each account screen's own server-error and permission copy. */
export function AccountState<T>({
  result,
  errorTitle,
  base,
  children,
}: {
  result: Result<T>;
  errorTitle: string;
  base: string;
  children: (data: T) => ReactNode;
}) {
  if (result.ok) return <>{children(result.data)}</>;
  const { problem } = result;
  if (problem.status === 403) return <PermissionDenied reason={problem.detail} backHref={`${base}/account`} backLabel="Go to My account" />;
  if (problem.status === 404) return <PermissionDenied variant="tenant" />;
  return <RetryError title={errorTitle} requestId={problem.requestId} />;
}
