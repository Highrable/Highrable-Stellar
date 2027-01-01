import { makeFunctionReference } from "convex/server";
import { v } from "convex/values";

import { action } from "../_generated/server";
import { requireVerifiedWallet } from "../service_listings/auth";
import { serviceInquiryStatusValidator } from "./schema";

import type { TServiceInquiryDetail, TServiceInquiryOfferResult } from "./helpers";

const getServiceInquiryDetailRef = makeFunctionReference<
  "query",
  { walletAddress: string; inquiryId: string },
  TServiceInquiryDetail | null
>("service_inquiries/queries:getServiceInquiryDetailInternal");

const getServiceInquiryOfferRef = makeFunctionReference<
  "query",
  { walletAddress: string; inquiryId: string },
  TServiceInquiryOfferResult | null
>("service_inquiries/queries:getServiceInquiryOfferInternal");

const serviceInquiryDetailValidator = v.union(
  v.null(),
  v.object({
    role: v.union(v.literal("client"), v.literal("freelancer")),
    status: serviceInquiryStatusValidator,
    listingTitle: v.string(),
  }),
);

const serviceInquiryOfferResultValidator = v.union(
  v.null(),
  v.object({
    status: serviceInquiryStatusValidator,
    offer: v.union(
      v.null(),
      v.object({
        offerId: v.id("serviceOffers"),
        currentVersion: v.number(),
        acceptedVersion: v.optional(v.number()),
        versions: v.array(
          v.object({
            versionNumber: v.number(),
            terms: v.object({
              scope: v.string(),
              deliverables: v.string(),
              amount: v.string(),
              assetContractId: v.string(),
              deliveryDeadlineAt: v.number(),
              reviewWindowSeconds: v.number(),
            }),
            proposedByUserId: v.id("users"),
            proposedAt: v.number(),
            decision: v.optional(
              v.object({
                status: v.union(v.literal("accepted"), v.literal("declined")),
                decidedByUserId: v.id("users"),
                decidedAt: v.number(),
              }),
            ),
          }),
        ),
      }),
    ),
  }),
);

export const getServiceInquiryDetail = action({
  args: {
    inquiryId: v.string(),
    sessionToken: v.optional(v.string()),
  },
  returns: serviceInquiryDetailValidator,
  handler: async (ctx, args): Promise<TServiceInquiryDetail | null> => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    return await ctx.runQuery(getServiceInquiryDetailRef, {
      walletAddress,
      inquiryId: args.inquiryId,
    });
  },
});

export const getServiceInquiryOffer = action({
  args: {
    inquiryId: v.string(),
    sessionToken: v.optional(v.string()),
  },
  returns: serviceInquiryOfferResultValidator,
  handler: async (ctx, args): Promise<TServiceInquiryOfferResult | null> => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    return await ctx.runQuery(getServiceInquiryOfferRef, {
      walletAddress,
      inquiryId: args.inquiryId,
    });
  },
});
