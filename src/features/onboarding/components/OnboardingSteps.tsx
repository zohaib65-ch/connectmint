"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { SparklesIcon } from "lucide-react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { FormAlert, InterestsForm, PrivacySettingsForm } from "@/features/profile-forms";
import { useOnline } from "@/hooks/use-online";
import type { Interest } from "@/lib/api/domains/interests/types";
import type { ChildrenVisibility, PrivacySettings } from "@/lib/api/domains/privacy/types";
import { saveInterestsAction, savePrivacyAction, skipInterestsAction } from "../actions";

const footerClass =
  "sticky bottom-0 -mx-4 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:bg-transparent md:px-0";

/** ONB-02: the shared privacy form with Back / Save and continue; saving also marks the step complete. */
export function OnboardingPrivacy(props: {
  campId: string;
  slug: string;
  settings: PrivacySettings;
  childrenData: ChildrenVisibility | null;
}) {
  const router = useRouter();
  return (
    <PrivacySettingsForm
      campId={props.campId}
      privacy={props.settings}
      childrenVisibility={props.childrenData}
      action={(campId, values, etags) => savePrivacyAction(campId, props.slug, values, etags, true)}
      onSaved={() => router.push(`/c/${props.slug}/welcome/interests`)}
      serverErrorText="We couldn't save your privacy settings. Your choices are still here, so try again."
      footer={({ pending, online }) => (
        <div className={footerClass}>
          {!online ? (
            <p className="mb-2 text-[13px] text-muted-foreground">You&apos;re offline. Connect to save your privacy settings.</p>
          ) : null}
          <div className="flex gap-2">
            <ButtonLink href={`/c/${props.slug}/welcome/household`} variant="ghost" className="min-h-11">
              Back
            </ButtonLink>
            <span className="flex-1" />
            <Button type="submit" className="min-h-11" disabled={!online || pending} aria-busy={pending}>
              {pending ? <Spinner aria-hidden /> : null}
              Save and continue
            </Button>
          </div>
        </div>
      )}
    />
  );
}

/** ONB-03: the shared interests form with Back, Skip for now and Save and continue. */
export function OnboardingInterests({
  campId,
  slug,
  catalog,
  selected,
}: {
  campId: string;
  slug: string;
  catalog: Interest[];
  selected: string[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [skipping, startSkip] = useTransition();
  const [skipError, setSkipError] = useState<{ text: string; requestId?: string } | null>(null);
  const next = `/c/${slug}/welcome/checklist`;

  const skip = () =>
    startSkip(async () => {
      setSkipError(null);
      const r = await skipInterestsAction(campId, slug);
      if (r.ok) return router.push(next);
      setSkipError({ text: r.problem.detail ?? "We couldn't save your interests. Try again.", requestId: r.problem.requestId });
    });

  const footer = (saving: boolean, withSave: boolean) => (
    <div className={footerClass}>
      {!online ? <p className="mb-2 text-[13px] text-muted-foreground">You&apos;re offline. Connect to save your interests.</p> : null}
      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`/c/${slug}/welcome/privacy`} variant="ghost" className="min-h-11">
          Back
        </ButtonLink>
        <span className="flex-1" />
        <Button type="button" variant="outline" className="min-h-11" disabled={!online || saving || skipping} onClick={skip}>
          {skipping ? <Spinner aria-hidden /> : null}
          Skip for now
        </Button>
        {withSave ? (
          <Button type="submit" className="min-h-11" disabled={!online || saving || skipping} aria-busy={saving}>
            {saving ? <Spinner aria-hidden /> : null}
            Save and continue
          </Button>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <FormAlert messages={skipError ? [skipError.text] : []} requestId={skipError?.requestId} />
      {catalog.length === 0 ? (
        <>
          <EmptyState
            icon={SparklesIcon}
            title="No interests yet"
            description="Your camp hasn't added interests yet. Skip this step and add them later in My Account."
          />
          {footer(false, false)}
        </>
      ) : (
        <InterestsForm
          campId={campId}
          catalog={catalog}
          selected={selected}
          busy={skipping}
          action={(id, values) => saveInterestsAction(id, slug, values, true)}
          onSaved={() => router.push(next)}
          footer={({ pending }) => footer(pending, true)}
        />
      )}
    </div>
  );
}
