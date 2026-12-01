import { ErrorState } from "@/components/shared/states/ErrorState";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import type { CampResolution } from "@/lib/tenant/resolve";

/**
 * What a page shows when its camp didn't resolve: the same neutral denial for another camp and for a camp that
 * doesn't exist (tests 1 and 15), or the load error. Rendered by the page itself, never by the layout, so the
 * page segment always renders.
 */
export function TenantDenied({ resolution }: { resolution: Extract<CampResolution, { ok: false }> }) {
  return (
    <div className="mx-auto w-full max-w-2xl py-12">
      {resolution.reason === "tenant" ? (
        <PermissionDenied variant="tenant" />
      ) : (
        <ErrorState requestId={resolution.requestId} description="We couldn't load this community. Refresh the page to try again." />
      )}
    </div>
  );
}
