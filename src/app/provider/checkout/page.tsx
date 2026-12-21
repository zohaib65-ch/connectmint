import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { adminAction } from "@/features/admin/actions";
import { completeBusinessCheckoutAction } from "@/features/businesses/actions";
import { completeHouseholdCheckoutAction } from "@/features/households/actions";
import { apiMode } from "@/lib/api";

export const metadata: Metadata = { title: "Payment" };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
/** Only same-app billing paths (a camp's, a household's or a business's) are allowed as return addresses. */
const safeReturn = (v: string) =>
  /^\/c\/[a-z0-9-]+\/admin\/billing$/.test(v) || /^\/homeconnect\/[a-z0-9-]+\/billing$/.test(v) || /^\/business\/[a-z0-9-]+\/settings\/billing$/.test(v) ? v : "/communities";

/**
 * Stand-in for the payment provider's hosted page (mock mode only). In real mode the API returns the provider's own
 * URL and this page is never linked. Card details are never collected here.
 */
async function CheckoutBody({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const session = one(sp.session).slice(0, 40);
  const campId = one(sp.camp).slice(0, 60);
  const householdId = one(sp.household).slice(0, 60);
  const businessId = one(sp.business).slice(0, 60);
  const back = safeReturn(one(sp.return));

  async function finish(outcome: "success" | "cancel") {
    "use server";
    if (businessId) await completeBusinessCheckoutAction(businessId, session, outcome);
    else if (householdId) await completeHouseholdCheckoutAction(householdId, session, outcome);
    else if (outcome === "success") await adminAction("completePortal", campId, session, "success");
    else await adminAction("completePortal", campId, session, "cancel");
    redirect(`${back}?checkout=${outcome}`);
  }

  return (
    <main id="main" className="grid min-h-dvh place-items-center bg-muted p-4">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LockIcon aria-hidden className="size-4" />
            Demo payment provider
          </p>
          <h1 className="font-heading text-xl font-semibold">Confirm your payment details</h1>
          <p className="text-sm text-muted-foreground">
            {apiMode === "mock"
              ? "This stands in for the provider's secure page in the demo. No card is collected; choosing Continue saves a test Visa ending 4242."
              : "This page is only used in the demo."}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <form noValidate action={finish.bind(null, "success")} className="flex-1">
              <Button type="submit" className="w-full" disabled={apiMode !== "mock" || !session}>
                Continue
              </Button>
            </form>
            <form noValidate action={finish.bind(null, "cancel")} className="flex-1">
              <Button type="submit" variant="outline" className="w-full">
                Cancel and go back
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}

export default function ProviderCheckoutPage(props: { searchParams: Promise<Search> }) {
  return (
    <Suspense>
      <CheckoutBody {...props} />
    </Suspense>
  );
}
