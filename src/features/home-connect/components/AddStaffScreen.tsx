"use client";

// HCL-03 Add staff: find someone with an account or a Staff Marketplace listing, or invite by email or phone; then
// role, what they may do, pay and working hours. Managers only.

import { zodResolver } from "@hookform/resolvers/zod";
import { BadgeCheckIcon, SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { TextField } from "@/components/forms/fields";
import { DateField } from "@/components/forms/fields-advanced";
import { RadioCardField } from "@/components/forms/fields-choice";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import type { StaffCandidate } from "@/lib/api/domains/home-connect/types";
import { addStaffAction, searchCandidatesAction } from "../actions";
import { jobRoleLabel, problemText } from "../labels";
import { newKey, PersonAvatar, useHcAction } from "./HcClient";
import { ScheduleField, scheduleSchema } from "./HcFormParts";
import { EmploymentFields, employmentSchema, permissionsOf, type EmploymentValues } from "./PeopleScreens";

const schema = employmentSchema
  .extend({
    source: z.enum(["account", "invite"]),
    candidateId: z.string(),
    candidateKind: z.enum(["user", "listing", ""]),
    inviteName: z.string(),
    inviteVia: z.enum(["email", "phone"]),
    inviteEmail: z.string(),
    invitePhone: z.string(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a start date."),
    days: scheduleSchema,
  })
  .superRefine((v, c) => {
    if (v.source === "account" && !v.candidateId) c.addIssue({ code: "custom", path: ["candidateId"], message: "Search for and choose a staff member." });
    if (v.source === "invite") {
      if (v.inviteName.trim().length < 2) c.addIssue({ code: "custom", path: ["inviteName"], message: "Enter their full name." });
      if (v.inviteVia === "email" && !/^\S+@\S+\.\S+$/.test(v.inviteEmail)) c.addIssue({ code: "custom", path: ["inviteEmail"], message: "Enter a valid email address." });
      if (v.inviteVia === "phone" && v.invitePhone.replace(/\D/g, "").length < 7) c.addIssue({ code: "custom", path: ["invitePhone"], message: "Enter a phone number with country code." });
    }
  });
type Values = z.infer<typeof schema>;

export function AddStaffScreen({ ctx }: { ctx: { campId: string; hcBase: string; base: string; currency: string; today: string } }) {
  const online = useOnline();
  const router = useRouter();
  const { exec, busy } = useHcAction();
  const [key] = useState(newKey);
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<StaffCandidate[] | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [picked, setPicked] = useState<StaffCandidate | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      source: "account",
      candidateId: "",
      candidateKind: "",
      inviteName: "",
      inviteVia: "email",
      inviteEmail: "",
      invitePhone: "",
      jobRole: "housekeeper",
      jobTitle: "",
      employmentType: "full_time",
      payMinor: null,
      payFrequency: "monthly",
      request_groceries: true,
      shop: false,
      view_meal_plan: true,
      startDate: ctx.today,
      days: (["mon", "tue", "wed", "thu", "fri"] as const).map((weekday) => ({ weekday, start: "08:00", end: "16:00" })),
    },
  });
  const source = useWatch({ control: form.control, name: "source" });
  const via = useWatch({ control: form.control, name: "inviteVia" });

  const search = async () => {
    if (q.trim().length < 2) {
      setSearchError("Type at least 2 letters.");
      return;
    }
    setSearching(true);
    setSearchError(null);
    const r = await searchCandidatesAction({ campId: ctx.campId, q: q.trim() }).catch(() => null);
    setSearching(false);
    if (!r) setSearchError("You’re offline or the server didn’t answer. Try again.");
    else if (!r.ok) setSearchError(problemText(r.problem));
    else setResults(r.data);
  };

  const pick = (c: StaffCandidate) => {
    setPicked(c);
    form.setValue("candidateId", c.staffUserId ?? c.listingId ?? "", { shouldValidate: true });
    form.setValue("candidateKind", c.staffUserId ? "user" : "listing");
    if (c.jobRoles[0]) form.setValue("jobRole", c.jobRoles[0]);
  };

  const submit = form.handleSubmit(async (v) => {
    const r = await exec(
      "add",
      () =>
        addStaffAction({
          campId: ctx.campId,
          key,
          source: v.source === "invite" ? "invite" : v.candidateKind === "listing" ? "listing" : "account",
          staffUserId: v.source === "account" && v.candidateKind === "user" ? v.candidateId : undefined,
          listingId: v.source === "account" && v.candidateKind === "listing" ? v.candidateId : undefined,
          invite: v.source === "invite" ? { name: v.inviteName.trim(), email: v.inviteVia === "email" ? v.inviteEmail.trim() : undefined, phone: v.inviteVia === "phone" ? v.invitePhone.trim() : undefined } : undefined,
          employment: {
            jobRole: v.jobRole,
            jobTitle: v.jobTitle || undefined,
            employmentType: v.employmentType,
            startDate: v.startDate,
            pay: v.payMinor ? { amount: { amountMinor: v.payMinor, currency: ctx.currency }, frequency: v.payFrequency } : undefined,
            permissions: permissionsOf(v),
          },
          schedule: { days: v.days },
        }),
      {
        success: (p) => (p.login.state === "invited" ? `${p.person.name} was added and invited` : `${p.person.name} was added`),
        refresh: false,
        onProblem: (p) => {
          const map: Record<string, keyof Values> = { candidate: "candidateId", "invite.name": "inviteName", "invite.email": "inviteEmail", "invite.phone": "invitePhone" };
          const known = p.errors?.filter((e) => map[e.field]) ?? [];
          known.forEach((e) => form.setError(map[e.field]!, { message: e.message }));
          return known.length > 0;
        },
        onOk: (p) => router.push(`${ctx.hcBase}/people/${p.person.id}`),
      },
    );
    return r;
  });

  return (
    <form noValidate onSubmit={submit} className="grid max-w-3xl gap-6">
      {!online ? <OfflineBanner message="You’re offline. Adding staff needs a connection." /> : null}
      <SectionCard title="Who">
        <div className="grid gap-5">
          <RadioCardField
            control={form.control}
            name="source"
            label="How do you want to add them?"
            options={[
              { value: "account", title: "Find them", description: "Someone with a CollabMint account or a Staff Marketplace listing." },
              { value: "invite", title: "Invite them", description: "Send an invitation by email or text message." },
            ]}
          />
          {source === "account" ? (
            <div className="grid gap-3">
              <Label htmlFor="cand-q">Search by name</Label>
              <div className="flex gap-2">
                <Input
                  id="cand-q"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void search();
                    }
                  }}
                  placeholder="For example, Grace"
                  autoComplete="off"
                />
                <Button type="button" variant="outline" className="min-h-11" onClick={() => void search()} disabled={!online || searching}>
                  {searching ? <Spinner /> : <SearchIcon aria-hidden />} Search
                </Button>
              </div>
              {searchError ? <p className="text-sm text-destructive">{searchError}</p> : null}
              {form.formState.errors.candidateId ? <p className="text-sm text-destructive">{form.formState.errors.candidateId.message}</p> : null}
              {results ? (
                results.length ? (
                  <ItemGroup className="gap-2" aria-label="Search results">
                    {results.map((c) => {
                      const id = c.staffUserId ?? c.listingId;
                      const on = picked && (picked.staffUserId ?? picked.listingId) === id;
                      return (
                        <Item key={id} variant="outline" className={on ? "border-brand" : undefined}>
                          <PersonAvatar person={c} />
                          <ItemContent>
                            <ItemTitle>
                              {c.name}
                              {c.verified ? <BadgeCheckIcon aria-label="Verified" className="size-4 text-success" /> : null}
                            </ItemTitle>
                            <ItemDescription>
                              {c.jobRoles.map((r) => jobRoleLabel[r]).join(", ")} · {c.staffUserId ? "Has an account" : "Marketplace listing"}
                            </ItemDescription>
                          </ItemContent>
                          <ItemActions>
                            <Button type="button" size="sm" variant={on ? "default" : "outline"} className="min-h-11" onClick={() => pick(c)} aria-pressed={!!on}>
                              {on ? "Chosen" : "Choose"}
                            </Button>
                          </ItemActions>
                        </Item>
                      );
                    })}
                  </ItemGroup>
                ) : (
                  <div className="rounded-card border p-4 text-sm">
                    <p>No one matches “{q}”.</p>
                    <p className="mt-1 text-muted-foreground">
                      Invite them instead, or{" "}
                      <ButtonLink href={`${ctx.base}/marketplace`} variant="link" className="h-auto p-0">
                        browse the Staff Marketplace
                      </ButtonLink>
                      .
                    </p>
                  </div>
                )
              ) : null}
            </div>
          ) : (
            <div className="grid gap-4">
              <TextField control={form.control} name="inviteName" label="Full name" autoComplete="off" />
              <RadioCardField
                control={form.control}
                name="inviteVia"
                label="Send the invitation by"
                options={[
                  { value: "email", title: "Email" },
                  { value: "phone", title: "Text message" },
                ]}
              />
              {via === "email" ? (
                <TextField control={form.control} name="inviteEmail" label="Email" type="email" autoComplete="off" />
              ) : (
                <TextField control={form.control} name="invitePhone" label="Mobile number" type="tel" inputMode="tel" autoComplete="off" description="Include the country code." />
              )}
            </div>
          )}
        </div>
      </SectionCard>

      <SectionCard title="Role and pay">
        <div className="grid gap-5">
          <EmploymentFields form={form as unknown as ReturnType<typeof useForm<EmploymentValues>>} currency={ctx.currency} />
          <DateField control={form.control} name="startDate" label="Start date" />
        </div>
      </SectionCard>

      <SectionCard title="Schedule">
        <ScheduleField control={form.control} name="days" />
      </SectionCard>

      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={busy === "add"} disabled={!online} className="min-h-11">
          Add staff
        </SubmitButton>
        <ButtonLink href={`${ctx.hcBase}/people`} variant="outline" className="min-h-11">
          Cancel
        </ButtonLink>
      </div>
    </form>
  );
}
