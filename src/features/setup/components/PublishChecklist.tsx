"use client";

import { CheckIcon, ChevronRightIcon, GlobeIcon, SparklesIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { SetupRequirement, SetupState } from "@/lib/api/domains/setup/types";
import { planLabel } from "@/lib/entitlements/plans";
import { formatInZone } from "@/lib/format/date";
import { publishAction } from "../actions";
import { signOutQuietAction } from "@/features/auth/actions";

function Group({ title, hint, items }: { title: string; hint: string; items: SetupRequirement[] }) {
  if (!items.length) return null;
  const done = items.filter((r) => r.met).length;
  return (
    <section aria-labelledby={`req-${title}`} className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id={`req-${title}`} className="text-base font-semibold">
          {title} <span className="text-sm font-normal text-muted-foreground">· {hint}</span>
        </h2>
        <span className="text-sm tabular text-muted-foreground">
          {done}/{items.length}
        </span>
      </div>
      <ul className="divide-y overflow-hidden rounded-card border">
        {items.map((r) => (
          <li key={r.key}>
            <Link
              href={r.href}
              aria-label={`${r.met ? "Edit" : "Finish"} ${r.label}`}
              className="group flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
            >
              <span
                aria-hidden
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border-2",
                  r.met ? "border-primary bg-primary text-primary-foreground" : "border-dashed border-muted-foreground/50",
                )}
              >
                {r.met ? <CheckIcon className="size-3.5" strokeWidth={3} /> : null}
              </span>
              <span className={cn("min-w-0 flex-1 text-sm", r.met ? "text-foreground" : "font-medium text-foreground")}>{r.label}</span>
              {r.met ? (
                <span className="text-[13px] text-muted-foreground">Done</span>
              ) : (
                <Badge variant="secondary" className="shrink-0">
                  To do
                </Badge>
              )}
              <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-control bg-muted/50 px-3 py-2.5">
      <p className="text-xl font-semibold tabular">{value}</p>
      <p className="text-[13px] text-muted-foreground">{label}</p>
    </div>
  );
}

/** SET-05: requirements from the server, summary and Publish portal (never optimistic, same key on retry). */
export function PublishChecklist({ state, timeZone, origin }: { state: SetupState; timeZone: string; origin: string }) {
  const router = useRouter();
  const online = useOnline();
  const key = useRef<string>(crypto.randomUUID());
  const [alert, setAlert] = useState<{ text: string; requestId?: string } | null>(null);
  const base = `/c/${state.slug}`;
  const firstUnmet = state.requirements.find((r) => r.required && !r.met);
  const metCount = state.requirements.filter((r) => r.met).length;
  const pct = state.requirements.length ? Math.round((metCount / state.requirements.length) * 100) : 0;

  const reason = !online ? "You're offline. Connect to publish your portal." : firstUnmet?.reason;
  // After publishing, sign out and send the admin to log in again.
  const finish = async () => {
    toast.add({ title: "Account created", description: "Sign in to open your camp.", type: "success" });
    await signOutQuietAction();
    router.replace("/login");
  };
  const publish = async () => {
    setAlert(null);
    const r = await publishAction(state.campId, state.slug, key.current);
    if (r.ok) {
      await finish();
      return;
    }
    const p = r.problem;
    if (p.code === "already_published") await finish();
    else if (p.code === "setup_incomplete") {
      setAlert({ text: `${p.detail ?? ""} Finish it, then publish again.` });
      router.refresh();
    } else if (p.status === 423) setAlert({ text: p.detail ?? "This community is suspended, so it can't be published." });
    else
      setAlert({
        text: "We couldn't publish your portal because the server didn't respond. Nothing was sent. Try again.",
        requestId: p.requestId,
      });
  };

  return (
    <div className="space-y-6">
      {alert ? (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground">
            {alert.text}
            {alert.requestId ? <span className="block tabular text-muted-foreground">Reference {alert.requestId}</span> : null}
          </AlertDescription>
        </Alert>
      ) : null}
      <section aria-label="Summary" className="@container overflow-hidden rounded-card border">
        <div className="flex items-start gap-3 bg-accent/50 p-4 md:p-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-primary text-primary-foreground">
            <SparklesIcon aria-hidden className="size-5" />
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-heading text-lg font-semibold">{state.campName}</p>
              <Badge variant="outline">{planLabel[state.plan]}</Badge>
            </div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <GlobeIcon aria-hidden className="size-4 shrink-0" />
              <span className="truncate">{`${origin}${base}`.replace(/^https?:\/\//, "")}</span>
            </p>
            <p className="text-[13px] text-muted-foreground">Trial ends {formatInZone(state.trialEndsAt, "date", timeZone)}</p>
          </div>
        </div>
        <div className="space-y-3 border-t p-4 md:p-5">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium">
              {metCount} of {state.requirements.length} steps done
            </span>
            <span className="tabular text-muted-foreground">{pct}%</span>
          </div>
          <Progress value={pct} aria-label="Setup progress" />
          <div className="grid grid-cols-2 gap-2 @md:grid-cols-5">
            <Stat label="Facilities" value={state.counts.facilities} />
            <Stat label="Committees" value={state.counts.plannedCommittees} />
            <Stat label="Policies" value={state.counts.policies} />
            <Stat label="Invitations" value={state.counts.invitationsHeld} />
            <Stat label="Codes" value={state.counts.enrollmentCodes} />
          </div>
        </div>
      </section>
      <Group title="Required" hint="needed to publish" items={state.requirements.filter((r) => r.required)} />
      <Group title="Recommended" hint="you can finish these later" items={state.requirements.filter((r) => !r.required)} />
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 border-t bg-card/95 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur md:-bottom-6 md:-mx-6 md:-mb-6 md:px-6 md:pb-6">
        {reason ? <p className="mb-2 text-[13px] text-muted-foreground">{reason}</p> : null}
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`${base}/setup/invite`} variant="ghost" className="min-h-11">
            Back
          </ButtonLink>
          <span className="flex-1" />
          <ConfirmDialog
            trigger={
              <Button type="button" className="min-h-11" disabled={Boolean(reason)}>
                Finish
              </Button>
            }
            title={`Publish ${state.campName}?`}
            description={`Residents can sign in straight away. We'll send ${state.counts.invitationsHeld} invitations and turn on ${state.counts.enrollmentCodes} enrollment codes.`}
            confirmLabel="Publish and finish"
            onConfirm={publish}
          />
        </div>
      </div>
    </div>
  );
}
