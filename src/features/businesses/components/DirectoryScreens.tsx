"use client";

// Public business directory (Addendum v4): search listed businesses by name, service and area. Kept light; the full
// marketplace in Batch 5 reuses DirectoryCard and the same API.

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BuildingIcon, GlobeIcon, MailIcon, MapPinIcon, PhoneIcon, SearchIcon } from "lucide-react";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ButtonLink } from "@/components/shared/ButtonLink";
import { SectionCard } from "@/components/shared/data/SectionCard";
import { EmptyState } from "@/components/shared/states/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FilterSelect, SearchBox, TextArea, TextInput, Toolbar, useAdminWrite, useParamNav } from "@/features/admin/components/kit";
import type { Business, DirectoryListing, DirectoryResults, ListingSettings } from "@/lib/api/domains/businesses/types";
import { updateListingAction } from "../actions";

type CardListing = Pick<DirectoryListing, "slug" | "name" | "industry" | "city" | "summary" | "services" | "areas">;

/** One business card. The public directory links to /directory; the Connect Marketplace passes its own href and badges. */
export function DirectoryCard({ listing: l, href, badges, footer }: { listing: CardListing; href?: string; badges?: ReactNode; footer?: ReactNode }) {
  return (
    <li className="flex flex-col gap-3 rounded-card border bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary/10 text-primary">
          <BuildingIcon aria-hidden className="size-5" />
        </span>
        <span className="min-w-0">
          <Link href={href ?? `/directory/${l.slug}`} className="font-heading font-semibold text-primary underline-offset-4 hover:underline">
            {l.name}
          </Link>
          <span className="block text-sm text-muted-foreground">{l.industry} · {l.city}</span>
        </span>
      </div>
      {badges ? <div className="flex flex-wrap gap-1">{badges}</div> : null}
      <p className="text-sm">{l.summary}</p>
      <div className="flex flex-wrap gap-1">
        {l.services.slice(0, 4).map((s) => (
          <Badge key={s} variant="secondary">{s}</Badge>
        ))}
        {l.services.length > 4 ? <Badge variant="outline">+{l.services.length - 4}</Badge> : null}
      </div>
      <p className="mt-auto flex items-start gap-1 text-xs text-muted-foreground">
        <MapPinIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        {l.areas.join(", ")}
      </p>
      {footer}
    </li>
  );
}

export function DirectoryScreen({ data, query }: { data: DirectoryResults; query: { q?: string; service?: string; area?: string } }) {
  const nav = useParamNav("/directory", query);
  return (
    <div className="space-y-6">
      <Toolbar>
        <SearchBox label="Search businesses" value={query.q ?? ""} onSearch={(q) => nav({ q: q || undefined })} />
        <FilterSelect label="Service" value={query.service ?? "all"} onChange={(v) => nav({ service: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any service" }, ...data.services.map((s) => ({ value: s, label: s }))]} />
        <FilterSelect label="Area" value={query.area ?? "all"} onChange={(v) => nav({ area: v === "all" ? undefined : v })} options={[{ value: "all", label: "Any area" }, ...data.areas.map((a) => ({ value: a, label: a }))]} />
      </Toolbar>
      <p className="text-sm text-muted-foreground" role="status">
        {data.results.length === data.total ? `${data.total} businesses` : `${data.results.length} of ${data.total} businesses`}
      </p>
      {data.results.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.results.map((l) => (
            <DirectoryCard key={l.slug} listing={l} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={SearchIcon} title="No businesses match" description="Try a different word, service or area." action={<ButtonLink href="/directory" variant="outline">Clear search</ButtonLink>} />
      )}
    </div>
  );
}

export function DirectoryDetail({ listing: l }: { listing: DirectoryListing }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        <p className="text-lg">{l.summary}</p>
        <SectionCard title="Services">
          <ul className="flex flex-wrap gap-2">
            {l.services.map((s) => (
              <li key={s}>
                <Link href={`/directory?service=${encodeURIComponent(s)}`}>
                  <Badge variant="secondary">{s}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
        <SectionCard title="Areas served">
          <p className="text-sm">{l.areas.join(", ")}</p>
        </SectionCard>
      </div>
      <SectionCard title="Contact">
        <ul className="space-y-3 text-sm">
          {l.locations.map((x) => (
            <li key={x.name} className="flex items-center gap-2">
              <MapPinIcon aria-hidden className="size-4 text-muted-foreground" />
              {x.name}, {x.city}
            </li>
          ))}
          {l.email ? (
            <li className="flex items-center gap-2">
              <MailIcon aria-hidden className="size-4 text-muted-foreground" />
              <a href={`mailto:${l.email}`} className="text-primary underline-offset-4 hover:underline">{l.email}</a>
            </li>
          ) : null}
          {l.phone ? (
            <li className="flex items-center gap-2">
              <PhoneIcon aria-hidden className="size-4 text-muted-foreground" />
              <a href={`tel:${l.phone.replace(/\s/g, "")}`} className="text-primary underline-offset-4 hover:underline">{l.phone}</a>
            </li>
          ) : null}
          {l.website ? (
            <li className="flex items-center gap-2">
              <GlobeIcon aria-hidden className="size-4 text-muted-foreground" />
              <a href={l.website} target="_blank" rel="noreferrer nofollow" className="text-primary underline-offset-4 hover:underline">{l.website.replace(/^https?:\/\//, "")}</a>
            </li>
          ) : null}
        </ul>
        {l.onCollabMint ? <p className="mt-4 text-xs text-muted-foreground">Runs on CollabMint BusinessConnect.</p> : null}
      </SectionCard>
    </div>
  );
}

/** Settings card: whether and how the business shows in the public directory. Services come from the catalogue. */
export function ListingCard({ business: b, listing }: { business: Business; listing: ListingSettings }) {
  const { run, pending, errors } = useAdminWrite();
  const [f, setF] = useState({ listed: listing.listed, summary: listing.summary, areas: listing.areas.join(", "), email: listing.email ?? "", phone: listing.phone ?? "", website: listing.website ?? "" });
  return (
    <SectionCard title="Business directory" action={listing.listed ? <ButtonLink href={`/directory/${b.slug}`} variant="ghost" size="sm">View listing</ButtonLink> : undefined}>
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Switch id="ls-listed" checked={f.listed} onCheckedChange={(listed) => setF({ ...f, listed })} />
          <Label htmlFor="ls-listed">Show {b.name} in the public directory</Label>
        </div>
        <TextArea id="ls-summary" label="What you do" value={f.summary} onChange={(summary) => setF({ ...f, summary })} error={errors.summary} maxLength={300} />
        <TextInput id="ls-areas" label="Areas you serve" value={f.areas} onChange={(areas) => setF({ ...f, areas })} error={errors.areas} description="Separate with commas." maxLength={400} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextInput id="ls-email" label="Public email" type="email" value={f.email} onChange={(email) => setF({ ...f, email })} error={errors.email} maxLength={120} />
          <TextInput id="ls-phone" label="Public phone" value={f.phone} onChange={(phone) => setF({ ...f, phone })} maxLength={40} />
          <TextInput id="ls-web" label="Website" type="url" value={f.website} onChange={(website) => setF({ ...f, website })} error={errors.website} maxLength={200} />
        </div>
        <p className="text-sm text-muted-foreground">Services listed: {listing.services.length ? listing.services.join(", ") : "none yet"} (your active services).</p>
        <SubmitButton pending={pending} onClick={() => run(() => updateListingAction(b.id, { ...f, areas: f.areas.split(",").map((a) => a.trim()).filter(Boolean), email: f.email || undefined, phone: f.phone || undefined, website: f.website || undefined }, listing.version), { success: f.listed ? "Listing saved" : "Removed from the directory" })}>
          Save listing
        </SubmitButton>
      </div>
    </SectionCard>
  );
}
