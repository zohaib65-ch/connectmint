// Directory (DIR-01 to DIR-05). Responses carry only the fields the viewer may see: a hidden field is absent,
// never "Hidden". No list or profile response carries child data; children come only from the children endpoint.

import type { BlockedReason } from "@/lib/permissions/access";

export type Paged<T> = { items: T[]; page: number; total: number };

export type DirectoryMembership = { type: "committee" | "group"; id: string; name: string; role?: "Chair" | "Admin" | "Member" };

export type PersonCard = {
  id: string;
  name: string;
  avatarUrl?: string;
  houseNumber?: string;
  /** Up to two, only memberships the viewer may discover. */
  memberships: DirectoryMembership[];
  canMessage: boolean;
  blocked: BlockedReason[];
  /** The viewer blocked this person (shared camp block list). The profile stays visible with Unblock. */
  youBlocked: boolean;
};

export type DirectoryPeopleQuery = {
  q?: string;
  house?: string;
  /** Interest ids, up to 5. */
  interest?: string[];
  /** `committee:{id}` or `group:{id}`. */
  membership?: string;
  page?: number;
  limit?: number;
};

export type DirectoryPeople = Paged<PersonCard> & {
  facets: {
    interests: { key: string; label: string }[];
    memberships: { type: "committee" | "group"; id: string; name: string }[];
  };
};

export type PersonProfile = {
  person: {
    id: string;
    name: string;
    avatarUrl?: string;
    houseNumber?: string;
    householdId?: string;
    bio?: string;
    phone?: string;
    email?: string;
    memberSince?: string;
  };
  interests?: { key: string; label: string }[];
  memberships: DirectoryMembership[];
  viewer: {
    isSelf: boolean;
    canMessage: boolean;
    canInvite: boolean;
    canIntroduce: boolean;
    introductionStatus?: "pending" | "declined";
    /** YYYY-MM-DD, when a declined request may be repeated. */
    introductionRetryAfter?: string;
    blocked: BlockedReason[];
    /** The viewer blocked this person: show "You blocked this person" with Unblock, and no Message or Invite. */
    youBlocked: boolean;
  };
};

export type MembershipStatus = "active" | "pending_verification" | "moving_out" | "inactive";

export type HouseholdAdult = { personId?: string; name?: string; avatarUrl?: string; optedIn: boolean; canMessage: boolean };

export type HouseholdRow = {
  id: string;
  houseNumber: string;
  adults: { personId?: string; name?: string; optedIn: boolean }[];
  adultCount: number;
  /** Only for `members.manage` holders. */
  membershipStatus?: MembershipStatus;
};

export type DirectoryHouseholdsQuery = {
  q?: string;
  house?: string;
  status?: MembershipStatus;
  sort?: "house" | "-house";
  page?: number;
  limit?: number;
};

export type HouseholdProfile = {
  id: string;
  houseNumber: string;
  membershipStatus: MembershipStatus;
  memberSince?: string;
  adults: HouseholdAdult[];
  adultCount: number;
  /** Aggregate count of children in the household; names and ages only from the children endpoint. */
  childCount: number;
  viewer: { canViewChildren: boolean; isOwnHousehold: boolean };
};

/** Never cached: `Cache-Control: no-store`. Ages in whole years; never a date of birth. */
export type HouseholdChildren = { items: { id: string; firstName: string; age?: number }[] };

export type DirectoryGroup = {
  type: "group" | "committee";
  id: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  category?: string;
  visibility: "public" | "private";
  /** Absent for private committees the viewer isn't a member of (COMMITTEES-2). */
  memberCount?: number;
  viewerStatus: "none" | "member" | "pending" | "invited";
};

export type DirectoryGroupsQuery = { q?: string; kind?: "group" | "committee"; category?: string; page?: number; limit?: number };

export type DirectoryGroups = Paged<DirectoryGroup> & { facets: { categories: { key: string; label: string }[] } };

export type InviteTarget = { type: "group" | "committee" | "event"; id: string; name: string };

export type InviteInput = { targetType: InviteTarget["type"]; targetId: string; note?: string };

export type IntroductionInput = { toPersonId: string; note: string };

export const DIRECTORY_PAGE_SIZE = 25;
export const MEMBERSHIP_STATUSES: { value: MembershipStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "pending_verification", label: "Pending verification" },
  { value: "moving_out", label: "Moving out" },
  { value: "inactive", label: "Inactive" },
];
