import "server-only";
import { resetAllDomainStores } from "../mock/core";
import { accountMock } from "./account/mock";
import { calendarMock } from "./calendar/mock";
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

export const domainMocks: DomainApis = {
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
};

export const resetDomainStores = resetAllDomainStores;
