import type { Metadata } from "next";
import { CompassIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";

export const metadata: Metadata = { title: "Page not found" };

/**
 * SYS-03: shown for any URL that doesn't match a route, and wherever a page calls `notFound()`.
 * Static (no API calls, no session read) so it renders the same signed in or out. "/" is routed by
 * src/proxy.ts: signed out → /login, signed in → the last camp's Home.
 */
export default function NotFound() {
  return (
    <main id="main" className="mx-auto w-full max-w-xl px-4 py-16">
      <EmptyState
        icon={CompassIcon}
        title="We can't find that page"
        description="The link may be mistyped, or the page may have moved or been removed. Check the address, or go back to your camp."
        action={
          <div className="flex flex-col gap-2 sm:flex-row">
            <ButtonLink href="/">Go to Home</ButtonLink>
            <ButtonLink href="/communities" variant="outline">
              Your communities
            </ButtonLink>
          </div>
        }
      />
    </main>
  );
}
