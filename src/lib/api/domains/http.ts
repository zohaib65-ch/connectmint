import "server-only";
import { accountHttp } from "./account/http";
import { calendarHttp } from "./calendar/http";
import { busHttp } from "./bus/http";
import type { DomainApis } from "./contract";
import { directoryHttp } from "./directory/http";
import { guideHttp } from "./guide/http";
import { interestsHttp } from "./interests/http";
import { onboardingHttp } from "./onboarding/http";
import { maintenanceHttp } from "./maintenance/http";
import { mapHttp } from "./map/http";
import { setupHttp } from "./setup/http";
import { wallHttp } from "./wall/http";
import { committeesHttp } from "./committees/http";
import { meetingsHttp } from "./meetings/http";
import { eventsHttp } from "./events/http";
import { financeHttp } from "./finance/http";
import { privacyHttp } from "./privacy/http";
import { messagingHttp } from "./messaging/http";
import { groupsHttp } from "./groups/http";
import { homeConnectHttp } from "./home-connect/http";
import { aiHttp } from "./ai/http";
import { adminHttp } from "./admin/http";
import { delegationsHttp } from "./delegations/http";
import { billingHttp } from "./billing/http";
import { platformHttp } from "./platform/http";
import { maintenanceReportsHttp } from "./maintenance-reports/http";
import { feedbackHttp } from "./feedback/http";
import { marketplaceHttp } from "./marketplace/http";
import { rewardsHttp } from "./rewards/http";
import { documentsHttp } from "./documents/http";
import { schoolHttp } from "./school/http";
import { facilitiesHttp } from "./facilities/http";
import { householdsHttp } from "./households/http";
import { householdOpsHttp } from "./household-ops/http";
import { staffHiringHttp } from "./staff-hiring/http";
import { campLinkHttp } from "./camp-link/http";
import { businessesHttp } from "./businesses/http";
import { connectHttp } from "./connect/http";
import { notifyHttp } from "./notify/http";
import { securityHttp } from "./security/http";

export const domainHttp: DomainApis = {
  ...householdsHttp,
  ...householdOpsHttp,
  ...staffHiringHttp,
  ...campLinkHttp,
  ...businessesHttp,
  ...connectHttp,
  ...notifyHttp,
  ...securityHttp,
  ...privacyHttp,
  ...interestsHttp,
  ...onboardingHttp,
  ...accountHttp,
  ...directoryHttp,
  ...guideHttp,
  ...calendarHttp,
  ...setupHttp,
  ...mapHttp,
  ...maintenanceHttp,
  ...wallHttp,
  ...committeesHttp,
  ...meetingsHttp,
  ...eventsHttp,
  ...financeHttp,
  ...messagingHttp,
  ...groupsHttp,
  ...busHttp,
  ...homeConnectHttp,
  ...aiHttp,
  ...adminHttp,
  ...delegationsHttp,
  ...billingHttp,
  ...platformHttp,
  ...maintenanceReportsHttp,
  ...feedbackHttp,
  ...marketplaceHttp,
  ...rewardsHttp,
  ...documentsHttp,
  ...schoolHttp,
  ...facilitiesHttp,
};
