"use client";

import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { HomeIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemContent, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { Spinner } from "@/components/ui/spinner";
import { CorrectionRequestDialog } from "@/features/profile-forms";
import { useOnline } from "@/hooks/use-online";
import type { ChildVisibility } from "@/lib/api/domains/privacy/types";
import type { HouseholdCorrection, MyHousehold } from "@/lib/api/domains/setup/types";
import { confirmHouseholdAction, requestCorrectionAction } from "../actions";

const OFFLINE = "You're offline. Connect to confirm your household.";

/** ONB-01: house, adults and (guardians only) children to confirm. */
export function HouseholdConfirmCard({
  campId,
  slug,
  household,
  childrenList,
  corrections,
}: {
  campId: string;
  slug: string;
  household: MyHousehold | null;
  childrenList: ChildVisibility[] | null;
  corrections: HouseholdCorrection[];
}) {
  const router = useRouter();
  const online = useOnline();
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const next = `/c/${slug}/welcome/privacy`;
  const openCorrections = corrections.filter((c) => c.status === "open");

  const confirm = () =>
    startTransition(async () => {
      if (!household) return;
      setAlert(null);
      const r = await confirmHouseholdAction(campId, slug, household.version);
      if (r.ok) return router.push(next);
      if (r.problem.status === 412) {
        setAlert("Your household details changed a moment ago. Check them again, then confirm.");
        router.refresh();
      } else setAlert(r.problem.detail ?? "We couldn't confirm your household. Try again.");
    });

  const actions = (
    <div className="sticky bottom-0 -mx-4 flex flex-col gap-2 border-t bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:static sm:mx-0 sm:flex-row sm:border-0 sm:bg-transparent sm:px-0">
      {!online ? <p className="text-[13px] text-muted-foreground">{OFFLINE}</p> : null}
      {household ? (
        <Button type="button" className="min-h-11" onClick={confirm} disabled={!online || pending} aria-busy={pending}>
          {pending ? <Spinner aria-hidden /> : null}
          Confirm household
        </Button>
      ) : null}
      <Button type="button" variant="outline" className="min-h-11" onClick={() => setOpen(true)} disabled={!online || pending}>
        Something&apos;s not right
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      {alert ? (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground">{alert}</AlertDescription>
        </Alert>
      ) : null}
      {openCorrections.length ? (
        <Alert>
          <AlertDescription className="text-foreground">
            You have {openCorrections.length === 1 ? "a correction request" : `${openCorrections.length} correction requests`} waiting for
            your camp admin.
          </AlertDescription>
        </Alert>
      ) : null}
      {household ? (
        <section aria-labelledby="household-title" className="space-y-4 rounded-card border bg-card p-4 shadow-card">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="household-title" className="text-base">
              Your house
            </h2>
            <HouseChip number={household.houseNumber} />
            <StatusBadge
              status={household.membershipStatus === "active" ? "active" : "pending_verification"}
              label={household.membershipStatus === "active" ? "Active" : "Waiting for verification"}
            />
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium">Adults</h3>
            <ItemGroup className="gap-2">
              {household.members.map((m) => (
                <Item key={m.personId} variant="outline" size="sm">
                  <ItemMedia>
                    <Avatar>
                      <AvatarFallback className="bg-muted">
                        <PersonPlaceholder />
                      </AvatarFallback>
                    </Avatar>
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>
                      {m.name}
                      {m.isMe ? <Badge variant="secondary">You</Badge> : null}
                    </ItemTitle>
                  </ItemContent>
                </Item>
              ))}
            </ItemGroup>
          </div>
          {childrenList?.length ? (
            <div>
              <h3 className="mb-2 text-sm font-medium">Children</h3>
              <ul className="space-y-1 text-sm">
                {childrenList.map((c) => (
                  <li key={c.childId}>
                    {c.firstName}, {c.age}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="hidden sm:block">{actions}</div>
        </section>
      ) : (
        <EmptyState
          icon={HomeIcon}
          title="No household on record"
          description="Your household isn't set up yet. Ask your camp admin to add you to your house."
        />
      )}
      <div className={household ? "sm:hidden" : undefined}>{actions}</div>
      <CorrectionRequestDialog
        open={open}
        onOpenChange={setOpen}
        campId={campId}
        members={household?.members ?? []}
        action={(id, values, key) => requestCorrectionAction(id, slug, values, key, true)}
        onSent={() => router.push(next)}
      />
    </div>
  );
}
