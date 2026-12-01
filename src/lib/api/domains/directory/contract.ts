// Directory domain contract (docs/api-contract.md § Directory).
import type { Session } from "../../contract";
import type {
  DirectoryGroups,
  DirectoryGroupsQuery,
  DirectoryHouseholdsQuery,
  DirectoryPeople,
  DirectoryPeopleQuery,
  HouseholdChildren,
  HouseholdProfile,
  HouseholdRow,
  IntroductionInput,
  InviteInput,
  InviteTarget,
  Paged,
  PersonProfile,
} from "./types";

export interface DirectoryApi {
  // GET /camps/{campId}/directory/people?q&house&interest&membership&page&limit (403 for STF, CRW)
  directoryPeople(session: Session, campId: string, query: DirectoryPeopleQuery): Promise<DirectoryPeople>;
  // GET /camps/{campId}/directory/people/{personId} (404 for opted-out, minor, missing or another camp)
  directoryPerson(session: Session, campId: string, personId: string): Promise<PersonProfile>;
  // GET /camps/{campId}/directory/households?q&house&status&sort&page&limit
  directoryHouseholds(session: Session, campId: string, query: DirectoryHouseholdsQuery): Promise<Paged<HouseholdRow>>;
  // GET /camps/{campId}/directory/households/{householdId} (404 missing or another camp)
  directoryHousehold(session: Session, campId: string, householdId: string): Promise<HouseholdProfile>;
  // GET /camps/{campId}/households/{householdId}/children (no-store; 403 when not authorised)
  directoryHouseholdChildren(session: Session, campId: string, householdId: string): Promise<HouseholdChildren>;
  // GET /camps/{campId}/directory/groups?q&kind&category&page&limit (403 for non-RES)
  directoryGroups(session: Session, campId: string, query: DirectoryGroupsQuery): Promise<DirectoryGroups>;
  // GET /camps/{campId}/me/invite-targets?forPersonId
  directoryInviteTargets(session: Session, campId: string, forPersonId?: string): Promise<{ items: InviteTarget[] }>;
  // POST /camps/{campId}/directory/people/{personId}/invites (403 invites_off, forbidden; 409 already_member, already_invited)
  directoryInvite(session: Session, campId: string, personId: string, input: InviteInput): Promise<{ id: string; status: "sent" }>;
  // POST /camps/{campId}/introductions (403 introductions_off, minor_restricted; 409 duplicate, cooldown)
  requestIntroduction(session: Session, campId: string, input: IntroductionInput): Promise<{ id: string; status: "pending" }>;
}
