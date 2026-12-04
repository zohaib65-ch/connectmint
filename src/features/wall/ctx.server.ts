import "server-only";
import { getEmergencyContacts } from "@/features/guide/api";
import { can, hasRole } from "@/lib/permissions/access";
import type { CampContext } from "@/lib/tenant/resolve";
import type { WallCtx } from "./context";

/** Builds the wall context from the resolved camp. UI checks only mirror the API's access. */
export async function wallCtx({ camp, access, me }: CampContext): Promise<WallCtx> {
  const staff = hasRole(access, "camp_admin") || hasRole(access, "coordinator");
  return {
    campId: camp.campId,
    slug: camp.slug,
    timeZone: camp.timeZone,
    me: { id: me.id, name: me.name },
    verified: staff || access.flags.isVerifiedAdult,
    canAnnounce: can(access, "notices.send"),
    moderator: can(access, "moderation.manage"),
    emergencyContacts: await getEmergencyContacts(camp.campId),
  };
}
