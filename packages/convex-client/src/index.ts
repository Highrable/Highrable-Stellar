import { api } from "@repo/backend/convex/_generated/api";
import { ConvexReactClient } from "convex/react";

import type { Doc, Id, TableNames } from "@repo/backend/convex/_generated/dataModel";
import type { FunctionArgs, FunctionReturnType } from "convex/server";

const DEFAULT_CONVEX_URL = "http://127.0.0.1:3210";

let cachedClient: ConvexReactClient | null = null;

export type TConvexTableName = TableNames;
export type TConvexDoc<TTableName extends TConvexTableName> = Doc<TTableName>;
export type TConvexId<TTableName extends TConvexTableName> = Id<TTableName>;
export type TConvexStorageId = Id<"_storage">;
export type TListOwnedServiceListingsArgs = FunctionArgs<
  typeof api.service_listings.listOwnedListings
>;
export type TListOwnedServiceListingsResult = FunctionReturnType<
  typeof api.service_listings.listOwnedListings
>;
export type TListPublishedServiceListingsArgs = FunctionArgs<
  typeof api.service_listings.listPublishedListings
>;
export type TListPublishedServiceListingsResult = FunctionReturnType<
  typeof api.service_listings.listPublishedListings
>;
export type TGetPublishedServiceListingArgs = FunctionArgs<
  typeof api.service_listings.getPublishedListing
>;
export type TGetPublishedServiceListingResult = FunctionReturnType<
  typeof api.service_listings.getPublishedListing
>;
export type TGetOwnedServiceListingForEditArgs = FunctionArgs<
  typeof api.service_listings.getOwnedListingForEdit
>;
export type TGetOwnedServiceListingForEditResult = FunctionReturnType<
  typeof api.service_listings.getOwnedListingForEdit
>;
export type TCreateServiceListingDraftArgs = FunctionArgs<
  typeof api.service_listings.createServiceListingDraft
>;
export type TCreateServiceListingDraftResult = FunctionReturnType<
  typeof api.service_listings.createServiceListingDraft
>;
export type TUpdateOwnedServiceListingArgs = FunctionArgs<
  typeof api.service_listings.updateOwnedServiceListing
>;
export type TUpdateOwnedServiceListingResult = FunctionReturnType<
  typeof api.service_listings.updateOwnedServiceListing
>;
export type TPublishOwnedServiceListingArgs = FunctionArgs<
  typeof api.service_listings.publishOwnedServiceListing
>;
export type TPublishOwnedServiceListingResult = FunctionReturnType<
  typeof api.service_listings.publishOwnedServiceListing
>;
export type TUnpublishOwnedServiceListingArgs = FunctionArgs<
  typeof api.service_listings.unpublishOwnedServiceListing
>;
export type TUnpublishOwnedServiceListingResult = FunctionReturnType<
  typeof api.service_listings.unpublishOwnedServiceListing
>;
export type TRequestServiceListingArgs = FunctionArgs<
  typeof api.service_listings.requestServiceListing
>;
export type TRequestServiceListingResult = FunctionReturnType<
  typeof api.service_listings.requestServiceListing
>;
export type TGetServiceInquiryDetailArgs = FunctionArgs<
  typeof api.service_inquiries.getServiceInquiryDetail
>;
export type TGetServiceInquiryDetailResult = FunctionReturnType<
  typeof api.service_inquiries.getServiceInquiryDetail
>;
export type TGetServiceInquiryOfferArgs = FunctionArgs<
  typeof api.service_inquiries.getServiceInquiryOffer
>;
export type TGetServiceInquiryOfferResult = FunctionReturnType<
  typeof api.service_inquiries.getServiceInquiryOffer
>;
export type TProposeServiceInquiryOfferArgs = FunctionArgs<
  typeof api.service_inquiries.proposeServiceInquiryOffer
>;
export type TProposeServiceInquiryOfferResult = FunctionReturnType<
  typeof api.service_inquiries.proposeServiceInquiryOffer
>;
export type TDecideServiceInquiryOfferArgs = FunctionArgs<
  typeof api.service_inquiries.decideServiceInquiryOffer
>;
export type TDecideServiceInquiryOfferResult = FunctionReturnType<
  typeof api.service_inquiries.decideServiceInquiryOffer
>;
export type TCloseServiceInquiryArgs = FunctionArgs<
  typeof api.service_inquiries.closeServiceInquiry
>;
export type TCloseServiceInquiryResult = FunctionReturnType<
  typeof api.service_inquiries.closeServiceInquiry
>;

export function resolveConvexUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_CONVEX_URL?.trim();

  if (!configuredUrl) {
    return DEFAULT_CONVEX_URL;
  }

  return configuredUrl;
}

export function getConvexClient(): ConvexReactClient {
  if (cachedClient) {
    return cachedClient;
  }

  cachedClient = new ConvexReactClient(resolveConvexUrl());
  return cachedClient;
}

export { api };
