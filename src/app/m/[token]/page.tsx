import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { getMaintenanceLink } from "@/features/maintenance/api";
import {
  ConfirmAddress,
  DeepLinkFrame,
  ExternalRequest,
  RetryButton,
  SwitchAccountButton,
} from "@/features/maintenance/components/DeepLinkCard";
import { LinkSkeleton } from "@/features/maintenance/components/Skeletons";

// The token is never logged or sent as a referrer (rule 18).
export const metadata: Metadata = { title: "Maintenance link", referrer: "no-referrer", robots: { index: false, follow: false } };

/** MNT-08 Maintenance email deep-link landing (public, outside the camp shell). */
export default function DeepLinkPage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <Suspense
      fallback={
        <main className="min-h-svh bg-background px-4">
          <LinkSkeleton />
        </main>
      }
    >
      <Landing params={params} />
    </Suspense>
  );
}

async function Landing({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const res = await getMaintenanceLink(token);
  const signIn = (
    <ButtonLink href={`/login?next=${encodeURIComponent(`/m/${token}`)}`} className="h-11 w-full">
      Sign in
    </ButtonLink>
  );
  if (!res.ok) {
    const p = res.problem;
    const kind = (p.current as { kind?: string } | undefined)?.kind;
    if (p.status === 410)
      return (
        <DeepLinkFrame camp={null}>
          <h1 className="text-xl">This link has expired</h1>
          {kind === "recipient_verification" ? (
            <p>This verification link has expired. Ask your camp admin to resend it.</p>
          ) : (
            <>
              <p>Open the request in ConnectMint, or ask the camp office to resend the email.</p>
              {signIn}
            </>
          )}
        </DeepLinkFrame>
      );
    if (p.status === 409)
      return (
        <DeepLinkFrame camp={null}>
          <h1 className="text-xl">This address is already confirmed</h1>
          <p>You don&apos;t need to do anything else.</p>
        </DeepLinkFrame>
      );
    if (p.status === 404)
      return (
        <DeepLinkFrame camp={null}>
          <h1 className="text-xl">This link isn&apos;t valid</h1>
          <p>Check you copied the whole link from the email.</p>
        </DeepLinkFrame>
      );
    if (p.status === 403 || p.status === 401)
      return (
        <DeepLinkFrame camp={null}>
          <h1 className="text-xl">This link isn&apos;t for your account</h1>
          <p>Sign in with the account the email was sent to.</p>
          <SwitchAccountButton token={token} />
        </DeepLinkFrame>
      );
    return (
      <DeepLinkFrame camp={null}>
        <h1 className="text-xl">We couldn&apos;t open this link</h1>
        <p>Try again in a moment.</p>
        <RetryButton />
      </DeepLinkFrame>
    );
  }
  const link = res.data;
  // Signed-in member with access: straight to MNT-03 (the redirect replaces the token URL in history).
  if (link.redirect) redirect(`/c/${link.redirect.campSlug}/maintenance/${link.redirect.requestId}`);
  return (
    <DeepLinkFrame camp={link.camp}>
      {link.kind === "recipient_verification" ? (
        <ConfirmAddress token={token} link={link} />
      ) : link.request ? (
        <ExternalRequest token={token} link={link} />
      ) : (
        <>
          <h1 className="text-xl">Sign in to view request {link.signInReference}</h1>
          {signIn}
        </>
      )}
    </DeepLinkFrame>
  );
}
