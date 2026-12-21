"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FlagIcon, MoreVerticalIcon, SendIcon } from "lucide-react";
import { z } from "zod";
import { DateField } from "@/components/forms/fields-advanced";
import { SelectField, TextareaField } from "@/components/forms/fields";
import { ToggleGroupField } from "@/components/forms/fields-choice";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { DateText } from "@/components/shared/display/DateText";
import { MetaList } from "@/components/shared/display/MetaList";
import { mainSideGrid } from "@/components/shared/layout-classes";
import { PermissionDenied } from "@/components/shared/states/PermissionDenied";
import { OfflineBanner } from "@/components/shared/states/OfflineBanner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { FieldGroup } from "@/components/ui/field";
import { ReportFlow } from "@/features/wall/components/ReportFlow";
import type { EmergencyContact } from "@/lib/api/domains/guide/types";
import type { ListingDetail } from "@/lib/api/domains/marketplace/types";
import { DialogShell, OnlineOnlyPage, PersonAvatar, Unmapped, newKey, useAction, useDialogForm } from "../../common/client";
import { sendContactAction } from "../actions";
import { weekdayOptions } from "../labels";
import { AvailabilitySummary, ContactRequestRow, VerificationPanel, VerifiedBadge } from "./MarketplaceParts";

type Ctx = { campId: string; base: string; timeZone: string; today: string; viewerId: string; canContact: boolean };

/** MKT-02: profile, verification and the household's request, with Contact and Report. */
export function ListingView({
  ctx,
  listing,
  emergencyContacts,
}: {
  ctx: Ctx;
  listing: ListingDetail;
  emergencyContacts: EmergencyContact[];
}) {
  const [contact, setContact] = useState(false);
  const [report, setReport] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const first = listing.staff.displayName.split(" ")[0]!;
  const open = listing.myRequest?.status === "sent" ? listing.myRequest : undefined;
  const blockedReason = open
    ? `You sent a request on ${new Intl.DateTimeFormat("en-GB", { timeZone: ctx.timeZone, day: "numeric", month: "short" }).format(new Date(open.sentAt))}. Wait for a reply or withdraw it in My requests.`
    : undefined;

  if (unavailable)
    return (
      <PermissionDenied
        reason="This listing isn't available. It may have been withdrawn, or its verification has expired."
        backHref={`${ctx.base}/marketplace/staff`}
        backLabel="Back to staff listings"
      />
    );

  const contactButton = ctx.canContact ? (
    <div className="flex flex-col gap-2">
      <Button className="h-11 w-full" disabled={Boolean(open)} onClick={() => setContact(true)}>
        <SendIcon aria-hidden />
        Send request
      </Button>
      {blockedReason ? <p className="text-sm text-muted-foreground">{blockedReason}</p> : null}
    </div>
  ) : null;

  return (
    <OnlineOnlyPage title="This listing needs a connection" description="You're offline. Connect to view this listing and send requests.">
      <OfflineBanner message="You're offline. Connect to view this listing and send requests." />
      <div className={mainSideGrid}>
        <div className="flex min-w-0 flex-col gap-4">
          <section aria-label="Profile" className="rounded-card border bg-card p-5 shadow-card">
            <div className="flex items-start gap-4">
              <PersonAvatar
                name={listing.staff.displayName}
                photoUrl={listing.staff.photoUrl}
                className="size-20 text-xl ring-4 ring-accent"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="font-heading text-xl font-semibold">{listing.staff.displayName}</p>
                <VerifiedBadge label="Verified by camp" />
                <p className="text-muted-foreground">{listing.headline}</p>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="size-11" aria-label="More actions" />}>
                  <MoreVerticalIcon aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setReport(true)}>
                    <FlagIcon aria-hidden />
                    Report listing
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {listing.services.map((s) => (
                <Badge key={s} variant="secondary">
                  {s}
                </Badge>
              ))}
            </div>
            <div className="mt-4 rounded-card bg-accent/60 p-3">
              <p className="mb-2 text-sm font-medium text-primary">Availability</p>
              <AvailabilitySummary weekdays={listing.availability.weekdays} timesOfDay={listing.availability.timesOfDay} />
            </div>
          </section>
          <SectionCard title={`About ${first}`}>
            <p className="whitespace-pre-line">{listing.about}</p>
            <div className="mt-4">
              <MetaList
                items={[
                  { label: "Languages", value: listing.languages.join(", ") },
                  ...(listing.experienceYears ? [{ label: "Experience", value: `${listing.experienceYears} years` }] : []),
                  { label: "Listed on", value: <DateText value={listing.listedAt} format="date" timeZone={ctx.timeZone} /> },
                ]}
              />
            </div>
          </SectionCard>
          {listing.myRequest ? (
            <SectionCard title="Your request">
              <ContactRequestRow
                r={listing.myRequest}
                campId={ctx.campId}
                base={ctx.base}
                viewerId={ctx.viewerId}
                timeZone={ctx.timeZone}
                showListing={false}
              />
            </SectionCard>
          ) : null}
        </div>
        <aside className="flex flex-col gap-4 lg:sticky lg:top-24" aria-label="Verification and contact">
          {contactButton ? <div className="hidden rounded-card border bg-card p-4 shadow-card lg:block">{contactButton}</div> : null}
          <SectionCard title="Verification">
            <VerificationPanel {...listing.verification} timeZone={ctx.timeZone} />
          </SectionCard>
        </aside>
      </div>
      {contactButton ? (
        <div className="sticky bottom-20 z-10 mt-4 rounded-card border bg-card p-3 shadow-card lg:hidden">{contactButton}</div>
      ) : null}
      {contact ? (
        <ContactRequestDialog
          ctx={ctx}
          listing={listing}
          first={first}
          onClose={() => setContact(false)}
          onUnavailable={() => setUnavailable(true)}
        />
      ) : null}
      <ReportFlow
        campId={ctx.campId}
        target={{ type: "marketplace_listing", id: listing.id }}
        open={report}
        onOpenChange={setReport}
        emergencyContacts={emergencyContacts}
      />
    </OnlineOnlyPage>
  );
}

function ContactRequestDialog({
  ctx,
  listing,
  first,
  onClose,
  onUnavailable,
}: {
  ctx: Ctx;
  listing: ListingDetail;
  first: string;
  onClose: () => void;
  onUnavailable: () => void;
}) {
  const router = useRouter();
  const { exec, pending } = useAction();
  const [key] = useState(newKey);
  const [notice, setNotice] = useState<string | null>(null);
  const schema = z.object({
    service: z.string().min(1, "Pick the service you need."),
    weekdays: z.array(z.string()),
    startDate: z.string().refine((v) => !v || v >= ctx.today, "Pick today or a later date."),
    message: z
      .string()
      .trim()
      .min(20, `Tell ${first} what you need, in 20 to 1000 characters.`)
      .max(1000, `Tell ${first} what you need, in 20 to 1000 characters.`),
  });
  type V = z.infer<typeof schema>;
  const { formId, form, alert, fail, c } = useDialogForm<V>(schema, {
    service: listing.services.length === 1 ? listing.services[0]! : "",
    weekdays: [],
    startDate: "",
    message: "",
  });
  const submit = form.handleSubmit(async (v) => {
    setNotice(null);
    await exec(
      "contact",
      () =>
        sendContactAction({
          campId: ctx.campId,
          listingId: listing.id,
          key,
          service: v.service,
          weekdays: v.weekdays.map(Number),
          startDate: v.startDate,
          message: v.message,
        }),
      {
        success: "Request sent",
        onOk: onClose,
        onProblem: (p) => {
          if (p.code === "duplicate") {
            onClose();
            router.refresh();
            return false;
          }
          if (p.code === "listing_unavailable") {
            onClose();
            onUnavailable();
            return true;
          }
          if (p.status === 429) {
            const secs = (p.current as { retryAfterSeconds?: number } | undefined)?.retryAfterSeconds ?? 600;
            setNotice(`You've sent several requests in a short time. Try again in ${Math.ceil(secs / 60)} minutes.`);
            return true;
          }
          if (p.status >= 500 || p.status === 0) {
            setNotice("We couldn't send your request. Try again.");
            return true;
          }
          fail(p);
          return true;
        },
      },
    );
  });
  return (
    <DialogShell
      title={`Contact ${first}`}
      description={`Your name and house number are shared with ${first} when you send this request.`}
      onClose={onClose}
      formId={formId}
      pending={pending}
      submitLabel="Send request"
    >
      <form id={formId} onSubmit={submit} noValidate>
        <FieldGroup>
          {notice ? (
            <Alert className="bg-attention-soft">
              <AlertDescription className="text-foreground">{notice}</AlertDescription>
            </Alert>
          ) : null}
          <Unmapped text={alert} />
          <SelectField
            name="service"
            control={c}
            label="Service"
            options={listing.services.map((s) => ({ value: s, label: s }))}
            placeholder="Choose a service"
          />
          <ToggleGroupField name="weekdays" control={c} label="Days needed (optional)" options={weekdayOptions} multiple />
          <DateField name="startDate" control={c} label="Start date (optional)" disabled={(d) => d < new Date(`${ctx.today}T00:00:00`)} />
          <TextareaField
            name="message"
            control={c}
            label="Message"
            rows={5}
            placeholder={`Tell ${first} what help you need, the days and the hours.`}
          />
        </FieldGroup>
      </form>
    </DialogShell>
  );
}
