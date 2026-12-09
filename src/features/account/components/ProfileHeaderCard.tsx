import Link from "next/link";
import { PersonPlaceholder } from "@/components/shared/media/InitialsAvatar";
import { resolveCamp } from "@/lib/tenant/resolve";
import { api, load } from "../api";
import { CameraIcon } from "lucide-react";
import { HouseChip } from "@/components/shared/display/HouseChip";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { Profile } from "@/lib/api/domains/account/types";
import type { RoleKey } from "@/lib/api/types";
import type { Access } from "@/lib/permissions/access";
import { roleLabels } from "@/lib/permissions/keys";
import { displayableAvatar } from "./avatar-url";

/** My Account header: large avatar with a change-photo link, name, house and this camp's roles. */
export function ProfileHeaderCard({
  base,
  profile,
  access,
  houseNumber,
  campName,
}: {
  base: string;
  profile: Profile;
  access: Access;
  houseNumber?: string;
  campName: string;
}) {
  const avatar = displayableAvatar(profile.avatarUrl);
  const roles = [...new Set(access.roles.map((r) => roleLabels[r.role as RoleKey] ?? r.role))];
  return (
    <section aria-label="Your profile" className="mb-6 flex items-center gap-4 rounded-card border bg-card p-4 shadow-card sm:gap-5 sm:p-6">
      <div className="relative shrink-0">
        <Avatar className="size-20 ring-4 ring-accent sm:size-24">
          {avatar ? <AvatarImage src={avatar} alt="" /> : null}
          <AvatarFallback className="bg-secondary text-2xl font-medium text-primary">
            <PersonPlaceholder className="text-primary" />
          </AvatarFallback>
        </Avatar>
        <Link
          href={`${base}/account#photo`}
          aria-label="Change photo"
          className="absolute -right-1 -bottom-1 flex size-11 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-card hover:bg-primary/90 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <CameraIcon aria-hidden className="size-4" />
        </Link>
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="truncate font-heading text-xl font-semibold sm:text-2xl">{profile.name}</p>
        <div className="flex flex-wrap items-center gap-2">
          {houseNumber ? <HouseChip number={houseNumber} /> : null}
          <span className="truncate text-sm text-muted-foreground">{profile.email}</span>
        </div>
        <ul aria-label={`Your roles in ${campName}`} className="flex flex-wrap gap-1.5">
          {roles.map((label) => (
            <li key={label}>
              <Badge variant="secondary">{label}</Badge>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Profile header for the account pages (desktop; on mobile the hub page shows it). */
export async function AccountProfileHeader({ slug }: { slug: string }) {
  const resolution = await resolveCamp(slug);
  if (!resolution.ok) return null;
  const { camp, access } = resolution.ctx;
  const [profile, household] = await Promise.all([
    load((s) => api.profile(s)),
    load((s) => api.myHousehold(s, camp.campId)).catch(() => null),
  ]);
  if (!profile.ok) return null;
  return (
    <ProfileHeaderCard
      base={`/c/${camp.slug}`}
      profile={profile.data}
      access={access}
      campName={camp.name}
      houseNumber={household?.ok ? household.data.houseNumber : undefined}
    />
  );
}
