import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { MailXIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { AcceptInvitation } from "@/features/auth/components/AcceptInvitation";
import { AuthCard } from "@/features/auth/components/AuthCard";
import { AuthFrame } from "@/features/auth/components/AuthFrame";
import { InvitationSkeleton } from "@/features/auth/components/InvitationSkeleton";
import { InvitationSummary } from "@/features/auth/components/InvitationSummary";
import { RegisterForm } from "@/features/auth/components/RegisterForm";
import { RetryError } from "@/features/auth/components/RetryError";
import { api, ApiError } from "@/lib/api";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Accept invitation", referrer: "no-referrer" };

/** AUTH-04 */
export default function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <AuthFrame>
      <Suspense fallback={<InvitationSkeleton />}>
        <Invitation params={params} />
      </Suspense>
    </AuthFrame>
  );
}

function Invalid({ title, description, signIn }: { title: string; description: string; signIn?: boolean }) {
  return (
    <div className="w-full lg:max-w-[440px]">
      <h1 className="sr-only">Accept invitation</h1>
      <EmptyState
        icon={MailXIcon}
        title={title}
        description={description}
        action={signIn ? <ButtonLink href="/login">Sign in</ButtonLink> : undefined}
      />
    </div>
  );
}

async function Invitation({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const session = await getSession();
  let invitation;
  let email: string | null = null;
  try {
    invitation = await api.invitation(session, token);
    if (session.token)
      email = await api.me(session).then(
        (m) => m.email,
        () => null,
      );
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 500;
    if (status === 410) return <Invalid title="This invitation has expired" description="Ask your camp admin to send a new one." />;
    if (status === 409) return <Invalid title="This invitation was already used" description="Sign in to open your community." signIn />;
    if (status === 404)
      return (
        <Invalid
          title="This invitation link isn't valid"
          description="Check you opened the full link from your email, or ask your camp admin for a new one."
        />
      );
    return (
      <div className="w-full lg:max-w-[440px]">
        <h1 className="sr-only">Accept invitation</h1>
        <RetryError
          title="We couldn't check your invitation"
          description="Try again in a moment."
          requestId={e instanceof ApiError ? e.problem.requestId : undefined}
        />
      </div>
    );
  }

  return (
    <AuthCard title={email ? `Join ${invitation.camp.name}` : "Create your account"} wide>
      <InvitationSummary invitation={invitation} />
      {email ? (
        <AcceptInvitation token={token} campName={invitation.camp.name} email={email} invitedEmail={invitation.invitedEmail} />
      ) : (
        <>
          <RegisterForm mode={{ kind: "invite", token, campName: invitation.camp.name }} />
          <p className="text-sm">
            Already have a ConnectMint account?{" "}
            <Link
              href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
              className="text-[var(--spruce)] underline underline-offset-4"
            >
              Sign in to accept
            </Link>
          </p>
        </>
      )}
    </AuthCard>
  );
}
