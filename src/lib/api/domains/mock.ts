import "server-only";
import { problem } from "../errors";
import { resetAllDomainStores } from "../mock/core";
import { campStatusOf } from "../mock/overrides";
import { accountMock } from "./account/mock";
import { calendarMock } from "./calendar/mock";
import { busMock } from "./bus/mock";
import type { DomainApis } from "./contract";
import { directoryMock } from "./directory/mock";
import { guideMock } from "./guide/mock";
import { interestsMock } from "./interests/mock";
import { onboardingMock } from "./onboarding/mock";
import { maintenanceMock } from "./maintenance/mock";
import { mapMock } from "./map/mock";
import { setupMock } from "./setup/mock";
import { wallMock } from "./wall/mock";
import { committeesMock } from "./committees/mock";
import { meetingsMock } from "./meetings/mock";
import { eventsMock } from "./events/mock";
import { financeMock } from "./finance/mock";
import { privacyMock } from "./privacy/mock";
import { messagingMock } from "./messaging/mock";
import { groupsMock } from "./groups/mock";
import { homeConnectMock } from "./home-connect/mock";
import { aiMock } from "./ai/mock";
import { adminMock } from "./admin/mock";
import { delegationsMock } from "./delegations/mock";
import { billingMock } from "./billing/mock";
import { platformMock } from "./platform/mock";
import { maintenanceReportsMock } from "./maintenance-reports/mock";
import { feedbackMock } from "./feedback/mock";
import { marketplaceMock } from "./marketplace/mock";
import { rewardsMock } from "./rewards/mock";
import { documentsMock } from "./documents/mock";
import { schoolMock } from "./school/mock";
import { facilitiesMock } from "./facilities/mock";
import { householdsMock } from "./households/mock";
import { householdOpsMock } from "./household-ops/mock";
import { staffHiringMock } from "./staff-hiring/mock";
import { campLinkMock } from "./camp-link/mock";
import { businessesMock } from "./businesses/mock";
import { connectMock } from "./connect/mock";
import { notifyMock } from "./notify/mock";
import { securityMock } from "./security/mock";

const composedMocks: DomainApis = {
  ...privacyMock,
  ...interestsMock,
  ...onboardingMock,
  ...accountMock,
  ...directoryMock,
  ...guideMock,
  ...calendarMock,
  ...setupMock,
  ...mapMock,
  ...maintenanceMock,
  ...wallMock,
  ...committeesMock,
  ...meetingsMock,
  ...eventsMock,
  ...financeMock,
  ...messagingMock,
  ...groupsMock,
  ...busMock,
  ...homeConnectMock,
  ...aiMock,
  ...adminMock,
  ...delegationsMock,
  ...billingMock,
  ...platformMock,
  ...maintenanceReportsMock,
  ...feedbackMock,
  ...marketplaceMock,
  ...rewardsMock,
  ...documentsMock,
  ...schoolMock,
  ...facilitiesMock,
  ...householdsMock,
  ...householdOpsMock,
  ...staffHiringMock,
  ...campLinkMock,
  ...businessesMock,
  ...connectMock,
  ...notifyMock,
  ...securityMock,
};

/**
 * Suspended camps are read-only in every domain (BIL rule 10): camp-scoped writes answer 423 tenant_suspended.
 * Admin applies its own rule (exports stay open); billing and the platform console stay open so the camp can be restored.
 */
const WRITE_VERB =
  /^(accept|act|activate|add|appoint|archive|assign|block|cancel|change|check|claim|close|complete|confirm|correct|create|decide|decline|delete|dismiss|edit|escalate|generate|grant|invite|join|leave|mark|move|pin|post|publish|react|release|remove|rename|reopen|reorder|report|request|resend|reset|resolve|respond|retract|retry|reverse|revoke|rsvp|save|send|set|submit|swap|tick|toggle|transfer|unblock|undo|unlink|unmark|unmute|unpin|unreact|update|vote|withdraw)(?=[A-Z]|$)/;
const EXEMPT = new Set([...Object.keys(adminMock), ...Object.keys(billingMock), ...Object.keys(platformMock), ...Object.keys(householdsMock), ...Object.keys(householdOpsMock), ...Object.keys(staffHiringMock), ...Object.keys(campLinkMock), ...Object.keys(businessesMock)]);

function guardSuspended(apis: DomainApis): DomainApis {
  const out: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(apis) as [string, unknown][]) {
    if (typeof fn !== "function" || EXEMPT.has(name) || !WRITE_VERB.test(name)) {
      out[name] = fn;
      continue;
    }
    const call = fn as (...args: unknown[]) => unknown;
    out[name] = async (...args: unknown[]) => {
      const campId = args[1];
      if (typeof campId === "string" && campStatusOf(campId).status === "suspended")
        throw problem(423, "tenant_suspended", "Camp suspended", "This camp is suspended, so changes are paused. Your camp admin can restore it.");
      return call(...args);
    };
  }
  return out as unknown as DomainApis;
}

export const domainMocks: DomainApis = guardSuspended(composedMocks);

export const resetDomainStores = resetAllDomainStores;
