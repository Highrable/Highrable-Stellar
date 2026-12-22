import { makeFunctionReference } from "convex/server";
import { v } from "convex/values";

import type { TServiceInquiryDetail } from "./helpers";

import { action } from "../_generated/server";
import { requireVerifiedWallet } from "../service_listings/auth";
import { serviceInquiryStatusValidator } from "./schema";

const getServiceInquiryDetailRef = makeFunctionReference<
  "query",
  { walletAddress: string; inquiryId: string },
  TServiceInquiryDetail | null
>("service_inquiries/queries:getServiceInquiryDetailInternal");

const serviceInquiryDetailValidator = v.union(
  v.null(),
  v.object({
    role: v.union(v.literal("client"), v.literal("freelancer")),
    status: serviceInquiryStatusValidator,
    listingTitle: v.string(),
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
