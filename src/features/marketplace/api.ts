import "server-only";
import { api } from "@/lib/api";
import type { ListingQuery } from "@/lib/api/domains/marketplace/types";
import { load } from "../common/server";

// Server Component loaders for MKT-01..03.

export const LISTINGS_PAGE_SIZE = 25;
export const STAFF_PAGE_SIZE = 20;

export const getMarketplace = (campId: string, tab: "listings" | "requests", q: Omit<ListingQuery, "limit">) =>
  load(async (s) => {
    const [requests, listings, facets] = await Promise.all([
      api.myContactRequests(s, campId, { page: tab === "requests" ? q.page : 1, limit: 20 }),
      tab === "listings" ? api.marketplaceListings(s, campId, { ...q, limit: LISTINGS_PAGE_SIZE }) : null,
      tab === "listings" ? api.marketplaceFacets(s, campId) : null,
    ]);
    return { requests, listings, facets };
  });

export const getListing = (campId: string, listingId: string) => load((s) => api.marketplaceListing(s, campId, listingId));

export const getStaffDirectory = (campId: string, q: { q?: string; role?: string; language?: string; page: number }) =>
  load(async (s) => {
    const [staff, facets] = await Promise.all([api.marketplaceStaff(s, campId, { ...q, limit: STAFF_PAGE_SIZE }), api.marketplaceFacets(s, campId)]);
    return { staff, facets };
  });
