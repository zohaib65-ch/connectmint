"use client";

import { BuildingIcon, FileTextIcon, PencilIcon, PlusIcon, Trash2Icon, UsersIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { StatusBadge } from "@/components/shared/display/StatusBadge";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogAction,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";
import { useOnline } from "@/hooks/use-online";
import type { FinanceSettings, PlannedCommittee, SchoolProfile, SetupState } from "@/lib/api/domains/setup/types";
import type { Problem } from "@/lib/api/problem";
import { savePlannedCommitteesAction } from "../actions";
import { committeeTypes, facilityTypes, policyCategories, type CommitteeValues } from "../schemas";
import { CommitteeDialog, FacilityDialog, PolicyDialog } from "./StructureDialogs";
import { FinanceSetupForm, SchoolInfoForm } from "./StructureForms";
import { SetupFooter } from "./SetupFooter";
import { useSetupStep } from "./use-setup-step";
import { MetaLine } from "@/components/shared/display/MetaLine";

const TABS = ["facilities", "committees", "policies", "school", "finance"] as const;
type Tab = (typeof TABS)[number];
const label = (list: readonly { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? v;
const OFFLINE = "You're offline. Connect to save your camp structure.";

function Locked({ text, billingHref }: { text: string; billingHref: string }) {
  return (
    <EmptyState
      icon={BuildingIcon}
      title="Not in your plan"
      description={text}
      action={<ButtonLink href={billingHref}>Change plan</ButtonLink>}
    />
  );
}

/** SET-03: five sections as URL-backed tabs with counts, plus the wizard footer. */
export function StructureTabs({
  campId,
  slug,
  state,
  features,
  school,
  finance,
}: {
  campId: string;
  slug: string;
  state: SetupState;
  features: readonly string[];
  school: SchoolProfile | null;
  finance: FinanceSettings | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const online = useOnline();
  const tabParam = params.get("tab") as Tab | null;
  const tab: Tab = tabParam && TABS.includes(tabParam) ? tabParam : "facilities";
  const billingHref = `/c/${slug}/admin`;
  const has = (f: string) => features.includes(f);
  const { structure, counts } = state;
  const step = useSetupStep(campId, slug, "structure", state.version, `/c/${slug}/setup/invite`);

  const [facilityOpen, setFacilityOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [committee, setCommittee] = useState<{ index: number | null; initial: PlannedCommittee | null } | null>(null);
  const [committeeProblem, setCommitteeProblem] = useState<Problem | null>(null);
  const [savingCommittees, startCommittees] = useTransition();
  const [dirty, setDirty] = useState<{ school: boolean; finance: boolean }>({ school: false, finance: false });
  const [leave, setLeave] = useState<null | "complete" | "skipped">(null);
  const onSchoolDirty = useCallback((d: boolean) => setDirty((x) => ({ ...x, school: d })), []);
  const onFinanceDirty = useCallback((d: boolean) => setDirty((x) => ({ ...x, finance: d })), []);

  const refresh = () => router.refresh();

  const saveCommittees = (items: PlannedCommittee[], toastTitle: string) =>
    startCommittees(async () => {
      setCommitteeProblem(null);
      const result = await savePlannedCommitteesAction(campId, slug, items, state.version);
      if (result.ok) {
        toast.add({ title: toastTitle, type: "success" });
        setCommittee(null);
        router.refresh();
        return;
      }
      if (result.problem.status === 412) router.refresh();
      setCommitteeProblem(result.problem);
      if (!committee) toast.add({ title: "Change not saved", description: result.problem.detail ?? "Try again.", type: "error" });
    });

  const submitCommittee = (values: CommitteeValues) => {
    const list = [...structure.plannedCommittees];
    if (committee?.index != null) list[committee.index] = values;
    else list.push(values);
    saveCommittees(list, committee?.index != null ? "Committee updated" : "Committee added");
  };

  const leaveWith = (status: "complete" | "skipped") => {
    if (dirty.school || dirty.finance) setLeave(status);
    else if (status === "complete") step.complete();
    else step.skip();
  };

  const tabLabel = (t: Tab, title: string, count: number | null) => (
    <TabsTrigger value={t}>
      {title}
      <Badge variant="secondary" className="tabular">
        {count == null ? "Not set" : count}
      </Badge>
    </TabsTrigger>
  );

  const addButton = (text: string, onClick: () => void) => (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" variant="outline" className="min-h-11" onClick={onClick} disabled={!online}>
        <PlusIcon aria-hidden />
        {text}
      </Button>
      {!online ? <span className="text-[13px] text-muted-foreground">{OFFLINE}</span> : null}
    </span>
  );

  const existingNames = structure.plannedCommittees.filter((_, i) => i !== committee?.index).map((c) => c.name.trim().toLowerCase());

  return (
    <div className="space-y-6">
      <p className="text-muted-foreground">Add what you have now. You can change all of this later in admin.</p>
      <Tabs value={tab} onValueChange={(t) => router.replace(`${pathname}?tab=${String(t)}`, { scroll: false })}>
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <TabsList>
            {tabLabel("facilities", "Facilities", counts.facilities || null)}
            {tabLabel("committees", "Committees", counts.plannedCommittees || null)}
            {tabLabel("policies", "Policies", counts.policies || null)}
            {tabLabel("school", "School", structure.schoolConfigured ? (school?.schools.length ?? 1) : null)}
            {tabLabel("finance", "Finance", structure.financeConfigured ? 1 : null)}
          </TabsList>
        </div>

        <TabsContent value="facilities" className="space-y-4 pt-4">
          {!has("facilities") ? (
            <Locked text="Facilities are included in Plus. Change your plan to add them." billingHref={billingHref} />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                New facilities stay closed to bookings until you set opening hours and rules in{" "}
                <Link href={`/c/${slug}/facilities`} className="text-primary underline underline-offset-4">
                  Facilities
                </Link>
                .
              </p>
              {structure.facilities.length ? (
                <ItemGroup className="gap-2">
                  {structure.facilities.map((f) => (
                    <Item key={f.id} variant="outline">
                      <ItemContent>
                        <ItemTitle>{f.name}</ItemTitle>
                        <ItemDescription>
                          <MetaLine>
                            {label(facilityTypes, f.type)}
                            <>Capacity {f.capacity}</>
                          </MetaLine>
                        </ItemDescription>
                      </ItemContent>
                      <ItemActions>
                        <StatusBadge status="closed" label="Inactive" />
                      </ItemActions>
                    </Item>
                  ))}
                </ItemGroup>
              ) : (
                <EmptyState
                  icon={BuildingIcon}
                  title="No facilities yet"
                  description="Facilities residents can book show here. You haven't added one yet. Add your pool, hall or courts."
                />
              )}
              {addButton("Add facility", () => setFacilityOpen(true))}
            </>
          )}
        </TabsContent>

        <TabsContent value="committees" className="space-y-4 pt-4">
          <p className="text-sm text-muted-foreground">
            Each committee needs a resident as chair, so you&apos;ll create these after residents join. We&apos;ll remind you.
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Suggested committees">
            {committeeTypes
              .filter((t) => t.value !== "other")
              .map((t) => (
                <Button
                  key={t.value}
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="min-h-11"
                  disabled={!online}
                  onClick={() =>
                    setCommittee({
                      index: null,
                      initial: {
                        name: t.value === "welcome" ? "Welcome Wagon" : `${t.label} committee`,
                        type: t.value,
                        visibility: "public",
                      },
                    })
                  }
                >
                  {t.label}
                </Button>
              ))}
          </div>
          {structure.plannedCommittees.length ? (
            <ItemGroup className="gap-2">
              {structure.plannedCommittees.map((c, i) => (
                <Item key={c.name} variant="outline">
                  <ItemContent>
                    <ItemTitle>{c.name}</ItemTitle>
                    <ItemDescription>
                      <MetaLine>
                        {label(committeeTypes, c.type)}
                        {c.visibility === "public" ? "Public" : "Private"}
                      </MetaLine>
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={`Edit ${c.name}`}
                      disabled={!online}
                      onClick={() => setCommittee({ index: i, initial: c })}
                    >
                      <PencilIcon aria-hidden />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11"
                      aria-label={`Remove ${c.name}`}
                      disabled={!online || savingCommittees}
                      onClick={() =>
                        saveCommittees(
                          structure.plannedCommittees.filter((_, j) => j !== i),
                          "Committee removed",
                        )
                      }
                    >
                      <Trash2Icon aria-hidden />
                    </Button>
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <EmptyState
              icon={UsersIcon}
              title="No planned committees"
              description="Committees you plan to start show here. You haven't added one yet. Start with a suggestion."
            />
          )}
          {addButton("Add committee", () => setCommittee({ index: null, initial: null }))}
        </TabsContent>

        <TabsContent value="policies" className="space-y-4 pt-4">
          <p className="text-sm text-muted-foreground">Policies stay as drafts until you publish them in Policies.</p>
          {structure.policies.length ? (
            <ItemGroup className="gap-2">
              {structure.policies.map((p) => (
                <Item key={p.id} variant="outline">
                  <ItemContent>
                    <ItemTitle>{p.title}</ItemTitle>
                    <ItemDescription>
                      <MetaLine>
                        {label(policyCategories, p.category)}
                        <>Effective {p.effectiveDate}</>
                      </MetaLine>
                    </ItemDescription>
                  </ItemContent>
                  <ItemActions>
                    <StatusBadge status="draft" label="Draft" />
                  </ItemActions>
                </Item>
              ))}
            </ItemGroup>
          ) : (
            <EmptyState
              icon={FileTextIcon}
              title="No policies yet"
              description="Policies show in the Camp Guide once published. You haven't added one yet."
            />
          )}
          {addButton("Add policy", () => setPolicyOpen(true))}
        </TabsContent>

        <TabsContent value="school" className="pt-4">
          {!has("school") || !school ? (
            <Locked text="School information is included in Plus. Change your plan to add it." billingHref={billingHref} />
          ) : (
            <SchoolInfoForm campId={campId} slug={slug} school={school} onDirtyChange={onSchoolDirty} />
          )}
        </TabsContent>

        <TabsContent value="finance" className="pt-4">
          {!has("finance") || !finance ? (
            <Locked text="Finance is included in Plus. Change your plan to set it up." billingHref={billingHref} />
          ) : (
            <FinanceSetupForm campId={campId} slug={slug} finance={finance} onDirtyChange={onFinanceDirty} />
          )}
        </TabsContent>
      </Tabs>

      {step.problem ? (
        <Alert variant="destructive">
          <AlertDescription className="text-foreground">{step.problem.detail ?? "We couldn't save this step. Try again."}</AlertDescription>
        </Alert>
      ) : null}

      <SetupFooter
        backHref={`/c/${slug}/setup/brand`}
        onSkip={() => leaveWith("skipped")}
        skipPending={step.skipping}
        primaryLabel="Continue"
        onPrimary={() => leaveWith("complete")}
        primaryPending={step.completing}
        offlineReason="Connect to save your camp structure."
      />

      <FacilityDialog open={facilityOpen} onOpenChange={setFacilityOpen} campId={campId} slug={slug} onSaved={refresh} />
      <PolicyDialog
        open={policyOpen}
        onOpenChange={setPolicyOpen}
        campId={campId}
        slug={slug}
        customAllowed={has("policies.custom")}
        billingHref={billingHref}
        onSaved={refresh}
      />
      <CommitteeDialog
        open={committee !== null}
        onOpenChange={(o) => !o && setCommittee(null)}
        title={committee?.index != null ? "Edit committee" : "Add committee"}
        initial={committee?.initial ?? null}
        existing={existingNames}
        pending={savingCommittees}
        problem={committeeProblem}
        onSubmit={submitCommittee}
      />
      <AlertDialog open={leave !== null} onOpenChange={(o) => !o && setLeave(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {dirty.school ? "Leave without saving school info?" : "Leave without saving finance settings?"}
            </AlertDialogTitle>
            <AlertDialogDescription>Your unsaved changes in this section will be lost.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Stay</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const s = leave;
                setLeave(null);
                if (s === "complete") step.complete();
                else step.skip();
              }}
            >
              Leave
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
