import "server-only";
import { accountHttp } from "./account/http";
import { calendarHttp } from "./calendar/http";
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

export const domainHttp: DomainApis = {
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
};
