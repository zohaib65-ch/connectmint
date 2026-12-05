"use client";

import { CheckCircle2Icon, CircleIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { MetaList } from "@/components/shared/display/MetaList";
import { ConfirmDialog } from "@/components/shared/overlays/ConfirmDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { SetupRequirement, SetupState } from "@/lib/api/domains/setup/types";
import { planLabel } from "@/lib/entitlements/plans";
import { formatInZone } from "@/lib/format/date";
import { committeeTypes } from "../schemas";
import { publishAction } from "../actions";

function Group({ title, items }: { title: string; items: SetupRequirement[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby={`req-${title}`} className="space-y-2">
      <h2 id={`req-${title}`} className="text-base">
        {title}
      </h2>
      <ItemGroup className="gap-2">
        {items.map((r) => (
          <Item key={r.key} variant="outline">
            <ItemMedia>
              {r.met ? (
                <CheckCircle2Icon aria-hidden className="text-primary" />
              ) : (
                <CircleIcon aria-hidden className="text-muted-foreground" />
              )}
            </ItemMedia>
            <ItemContent>
              <ItemTitle>{r.label}</ItemTitle>
              <span className="text-sm text-muted-foreground">{r.met ? "Done" : "Not done"}</span>
            </ItemContent>
            <ItemActions>
              <ButtonLink href={r.href} variant="ghost" size="sm" className="min-h-11" aria-label={`Edit ${r.label}`}>
                Edit
              </ButtonLink>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </section>
  );
}

/** SET-05: requirements from the server, summary and Publish portal (never optimistic, same key on retry). */
export function PublishChecklist({ state, timeZone, origin }: { state: SetupState; timeZone: string; origin: string }) {
  const router = useRouter();
  const online = useOnline();
  const key = useRef<string>(crypto.randomUUID());
  const [alert, setAlert] = useState<{ text: string; requestId?: string } | null>(null);
  const [result, setResult] = useState<{ sent: number } | null>(state.status === "published" ? { sent: 0 } : null);
  const base = `/c/${state.slug}`;
  const firstUnmet = state.requirements.find((r) => r.required && !r.met);

  if (result)
    return (
      <div className="space-y-6">
        <Alert>
          <CheckCircle2Icon aria-hidden />
          <AlertTitle>{state.campName} is live</AlertTitle>
          <AlertDescription className="text-foreground">
            Residents can sign in now{result.sent ? `, and we've sent ${result.sent} invitations` : ""}.
          </AlertDescription>
        </Alert>
        {state.structure.plannedCommittees.length ? (
          <section aria-labelledby="planned" className="space-y-2">
            <h2 id="planned" className="text-base">
              Planned committees
            </h2>
            <ItemGroup className="gap-2">
              {state.structure.plannedCommittees.map((c) => {
                const q = new URLSearchParams({ name: c.name, type: c.type, visibility: c.visibility });
                return (
                  <Item key={c.name} variant="outline">
                    <ItemContent>
                      <ItemTitle>{c.name}</ItemTitle>
                      <span className="text-sm text-muted-foreground">{committeeTypes.find((t) => t.value === c.type)?.label}</span>
                    </ItemContent>
                    <ItemActions>
                      <ButtonLink href={`${base}/committees/new?${q}`} variant="outline" size="sm" className="min-h-11">
                        Create committee
                      </ButtonLink>
                    </ItemActions>
                  </Item>
                );
              })}
            </ItemGroup>
          </section>
        ) : null}
        <ButtonLink href={`${base}/home`}>Go to Home</ButtonLink>
      </div>
    );

  const reason = !online ? "You're offline. Connect to publish your portal." : firstUnmet?.reason;
  const publish = async () => {
    setAlert(null);
    const r = await publishAction(state.campId, state.slug, key.current);
    if (r.ok) {
      toast.add({ title: "Portal published", type: "success" });
      setResult({ sent: r.data.invitationsSent });
      router.refresh();
      return;
    }
    const p = r.problem;
    if (p.code === "already_published") setResult({ sent: 0 });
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
      <div className="grid gap-6 md:grid-cols-12">
        <div className="space-y-6 md:col-span-7">
          <Group title="Required" items={state.requirements.filter((r) => r.required)} />
          <Group title="Recommended" items={state.requirements.filter((r) => !r.required)} />
        </div>
        <section aria-labelledby="summary" className="space-y-2 rounded-card border bg-card p-4 md:col-span-5 shadow-card">
          <h2 id="summary" className="text-base">
            Summary
          </h2>
          <MetaList
            items={[
              { label: "Camp name", value: state.campName },
              { label: "Address", value: `${origin}${base}` },
              { label: "Plan", value: `${planLabel[state.plan]}. Trial ends ${formatInZone(state.trialEndsAt, "date", timeZone)}` },
              { label: "Facilities", value: state.counts.facilities },
              { label: "Planned committees", value: state.counts.plannedCommittees },
              { label: "Policies", value: state.counts.policies },
              { label: "Invitations waiting", value: state.counts.invitationsHeld },
              { label: "Enrollment codes", value: state.counts.enrollmentCodes },
            ]}
          />
        </section>
      </div>
      <div className="sticky bottom-0 -mx-4 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:bg-transparent md:px-0">
        {reason ? <p className="mb-2 text-[13px] text-muted-foreground">{reason}</p> : null}
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`${base}/setup/invite`} variant="ghost" className="min-h-11">
            Back
          </ButtonLink>
          <span className="flex-1" />
          <ConfirmDialog
            trigger={
              <Button type="button" className="min-h-11" disabled={Boolean(reason)}>
                Publish portal
              </Button>
            }
            title={`Publish ${state.campName}?`}
            description={`Residents can sign in straight away. We'll send ${state.counts.invitationsHeld} invitations and turn on ${state.counts.enrollmentCodes} enrollment codes.`}
            confirmLabel="Publish portal"
            onConfirm={publish}
          />
        </div>
      </div>
    </div>
  );
}
