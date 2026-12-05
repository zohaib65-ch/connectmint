// Every domain's contract, composed into ConnectMintApi (src/lib/api/contract.ts).
import type { AccountApi } from "./account/contract";
import type { CalendarApi } from "./calendar/contract";
import type { DirectoryApi } from "./directory/contract";
import type { GuideApi } from "./guide/contract";
import type { InterestsApi } from "./interests/contract";
import type { OnboardingApi } from "./onboarding/contract";
import type { MaintenanceApi } from "./maintenance/contract";
import type { MapApi } from "./map/contract";
import type { SetupApi } from "./setup/contract";
import type { WallApi } from "./wall/contract";
import type { CommitteesApi } from "./committees/contract";
import type { MeetingsApi } from "./meetings/contract";
import type { EventsApi } from "./events/contract";
import type { FinanceApi } from "./finance/contract";
import type { PrivacyApi } from "./privacy/contract";

export interface DomainApis extends PrivacyApi, InterestsApi, OnboardingApi, AccountApi, DirectoryApi, GuideApi, CalendarApi, SetupApi,
    MapApi,
    MaintenanceApi,
    WallApi,
    CommitteesApi,
    MeetingsApi,
    EventsApi,
    FinanceApi {}
