// Every domain's contract, composed into CollabMintApi (src/lib/api/contract.ts).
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
import type { MessagingApi } from "./messaging/contract";
import type { GroupsApi } from "./groups/contract";
import type { BusApi } from "./bus/contract";
import type { HomeConnectApi } from "./home-connect/contract";
import type { AiApi } from "./ai/contract";
import type { AdminApi } from "./admin/contract";
import type { DelegationsApi } from "./delegations/contract";
import type { BillingApi } from "./billing/contract";
import type { PlatformApi } from "./platform/contract";
import type { MaintenanceReportsApi } from "./maintenance-reports/contract";
import type { FeedbackApi } from "./feedback/contract";
import type { MarketplaceApi } from "./marketplace/contract";
import type { RewardsApi } from "./rewards/contract";
import type { DocumentsApi } from "./documents/contract";
import type { SchoolApi } from "./school/contract";
import type { FacilitiesApi } from "./facilities/contract";
import type { HouseholdsApi } from "./households/contract";
import type { HouseholdOpsApi } from "./household-ops/contract";
import type { StaffHiringApi } from "./staff-hiring/contract";
import type { CampLinkApi } from "./camp-link/contract";
import type { BusinessesApi } from "./businesses/contract";
import type { ConnectApi } from "./connect/contract";
import type { NotifyApi } from "./notify/contract";
import type { SecurityApi } from "./security/contract";

export interface DomainApis extends PrivacyApi, InterestsApi, OnboardingApi, AccountApi, DirectoryApi, GuideApi, CalendarApi, SetupApi,
    MapApi,
    MaintenanceApi,
    WallApi,
    CommitteesApi,
    MeetingsApi,
    EventsApi,
    FinanceApi,
    MessagingApi,
    GroupsApi,
    BusApi,
    HomeConnectApi,
    AiApi,
    AdminApi,
    DelegationsApi,
    BillingApi,
    PlatformApi,
    FacilitiesApi,
    SchoolApi,
    DocumentsApi,
    RewardsApi,
    MarketplaceApi,
    FeedbackApi,
    MaintenanceReportsApi,
    HouseholdsApi,
    HouseholdOpsApi,
    StaffHiringApi,
    CampLinkApi,
    BusinessesApi,
    ConnectApi,
    NotifyApi,
    SecurityApi {}
