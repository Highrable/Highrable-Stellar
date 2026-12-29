import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

import { createStringEnum } from "../_shared/enum";

const serviceInquiryStatusEnum = createStringEnum([
  "open",
  "offer_sent",
  "accepted",
  "closed",
] as const);

export const serviceInquiryStatusValidator = serviceInquiryStatusEnum.validator;

export type TServiceInquiryStatus = Infer<typeof serviceInquiryStatusValidator>;

export const serviceOfferTermsValidator = v.object({
  scope: v.string(),
  deliverables: v.string(),
  amount: v.string(),
  assetContractId: v.string(),
  deliveryDeadlineAt: v.number(),
  reviewWindowSeconds: v.number(),
});

export type TServiceOfferTerms = Infer<typeof serviceOfferTermsValidator>;

export default defineTable({
  listingId: v.id("serviceListings"),
  clientId: v.id("users"),
  freelancerId: v.id("users"),
  status: serviceInquiryStatusValidator,
}).index("by_listingId_clientId", ["listingId", "clientId"]);

export const serviceOffers = defineTable({
  inquiryId: v.id("serviceInquiries"),
  currentVersion: v.number(),
  acceptedVersion: v.optional(v.number()),
}).index("by_inquiryId", ["inquiryId"]);

export const serviceOfferVersions = defineTable({
  offerId: v.id("serviceOffers"),
  versionNumber: v.number(),
  terms: serviceOfferTermsValidator,
  proposedByUserId: v.id("users"),
  proposedAt: v.number(),
  proposalOperationId: v.string(),
  decision: v.optional(
    v.object({
      status: v.union(v.literal("accepted"), v.literal("declined")),
      decidedByUserId: v.id("users"),
      decidedAt: v.number(),
      operationId: v.string(),
    }),
  ),
})
  .index("by_offerId_versionNumber", ["offerId", "versionNumber"])
  .index("by_offerId_proposalOperationId", ["offerId", "proposalOperationId"])
  .index("by_offerId_decisionOperationId", ["offerId", "decision.operationId"]);
