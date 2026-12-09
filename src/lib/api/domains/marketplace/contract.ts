import type { Session } from "../../contract";
import type { ContactInput, ContactRequest, ContactStatus, ListingDetail, ListingQuery, ListingSummary, MarketplaceFacets, StaffEntry } from "./types";

export interface MarketplaceApi {
  // GET /camps/{campId}/marketplace/listings
  marketplaceListings(session: Session, campId: string, q: ListingQuery): Promise<{ items: ListingSummary[]; total: number }>;
  // GET /camps/{campId}/marketplace/listings/{listingId}
  marketplaceListing(session: Session, campId: string, listingId: string): Promise<ListingDetail>;
  // POST /camps/{campId}/marketplace/listings/{listingId}/contact-requests (Idempotency-Key)
  sendContactRequest(session: Session, campId: string, listingId: string, input: ContactInput, key: string): Promise<ContactRequest>;
  // GET /camps/{campId}/marketplace/contact-requests/mine
  myContactRequests(session: Session, campId: string, q: { status?: ContactStatus; page: number; limit: number }): Promise<{ items: ContactRequest[]; total: number; openCount: number }>;
  // POST /camps/{campId}/marketplace/contact-requests/{requestId}/withdraw (If-Match, Idempotency-Key)
  withdrawContactRequest(session: Session, campId: string, requestId: string, version: number, key: string): Promise<ContactRequest>;
  // GET /camps/{campId}/marketplace/staff
  marketplaceStaff(session: Session, campId: string, q: { q?: string; role?: string; language?: string; page: number; limit: number }): Promise<{ items: StaffEntry[]; total: number }>;
  // GET /camps/{campId}/marketplace/facets (proposed: filter options from the verified data)
  marketplaceFacets(session: Session, campId: string): Promise<MarketplaceFacets>;
}
