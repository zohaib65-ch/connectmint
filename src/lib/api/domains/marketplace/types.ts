// Staff marketplace (docs/api-contract.md § Marketplace). Only verified, current listings and staff are returned.

export type TimeOfDay = "morning" | "afternoon" | "evening";
export type VerificationCheck = "id_check" | "reference_check" | "right_to_work";
export type ContactStatus = "sent" | "accepted" | "declined" | "withdrawn" | "expired";

export type ListingSummary = {
  id: string;
  staff: { id: string; displayName: string; photoUrl?: string };
  headline: string;
  services: string[];
  languages: string[];
  availability: { weekdays: number[]; timesOfDay: TimeOfDay[] };
  verifiedAt: string;
  listedAt: string;
};

export type ContactRequest = {
  id: string;
  listing: { id: string; displayName: string; headline: string };
  service: string;
  weekdays?: number[];
  startDate?: string;
  message: string;
  status: ContactStatus;
  sentBy: { id: string; name: string };
  sentAt: string;
  expiresAt: string;
  decidedAt?: string;
  conversationId?: string;
  version: number;
};

export type ListingDetail = ListingSummary & {
  about: string;
  experienceYears?: number;
  verification: { verifiedAt: string; verifiedByRole: string; checks: VerificationCheck[] };
  myRequest?: ContactRequest;
};

export type StaffEntry = {
  id: string;
  displayName: string;
  photoUrl?: string;
  roles: string[];
  languages: string[];
  verification: { verifiedAt: string; checks: VerificationCheck[]; expiresAt?: string };
  listingId?: string;
};

export type ListingQuery = { q?: string; service?: string[]; language?: string[]; weekday?: string[]; timeOfDay?: string[]; page: number; limit: number };
export type ContactInput = { service: string; weekdays?: number[]; startDate?: string; message: string };
export type MarketplaceFacets = { services: string[]; languages: string[]; roles: string[] };
