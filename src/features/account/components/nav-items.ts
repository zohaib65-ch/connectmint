import type { Access } from "@/lib/permissions/access";
import { can, hasRole } from "@/lib/permissions/access";

export type AccountNavKey = "profile" | "privacy" | "interests" | "notifications" | "household" | "security" | "communities";
export type AccountNavItem = { key: AccountNavKey; href: string; label: string; description: string };

/** Which account pages a member sees. Mirrors the API: households (and so privacy and interests) are for residents. */
export function accountNavItems(base: string, access: Access): AccountNavItem[] {
  const resident = access.permissions.some((p) => p.key === "household.manage") || can(access, "household.manage");
  const guardian = hasRole(access, "guardian");
  const items: (AccountNavItem | false)[] = [
    { key: "profile", href: `${base}/account`, label: "Profile", description: "Photo, name, phone and bio" },
    (resident || guardian) && {
      key: "privacy",

      href: `${base}/account/privacy`,
      label: "Privacy",
      description: "Directory listing and who can message you",
    },
    resident && {
      key: "interests",

      href: `${base}/account/interests`,
      label: "Interests",
      description: "Used for group and event suggestions",
    },
    {
      key: "notifications",

      href: `${base}/account/notifications`,
      label: "Notifications",
      description: "Channels, push, quiet hours and mutes",
    },
    resident && {
      key: "household",

      href: `${base}/account/household`,
      label: "My household",
      description: "Your house record and corrections",
    },
    {
      key: "security",

      href: `${base}/account/security`,
      label: "Password and sessions",
      description: "Change your password, sign out devices",
    },
    { key: "communities", href: `${base}/account/communities`, label: "My communities", description: "Switch or leave a community" },
  ];
  return items.filter((i): i is AccountNavItem => Boolean(i));
}
