import { v } from "convex/values";

import type { TServiceInquiryDetail } from "./helpers";

import { internalQuery } from "../_generated/server";
import { ForbiddenError } from "../_shared/errors";
import { findUserByWallet, sanitizeUserWalletAddress } from "../users/helpers";
import { findServiceInquiryParticipant } from "./helpers";

export const getServiceInquiryDetailInternal = internalQuery({
  args: {
    walletAddress: v.string(),
    inquiryId: v.string(),
  },
  handler: async (ctx, { walletAddress, inquiryId }): Promise<TServiceInquiryDetail | null> => {
    const user = await findUserByWallet(ctx, sanitizeUserWalletAddress(walletAddress));
    if (!user) throw new ForbiddenError("A valid Highrable session is required.");

    const participant = await findServiceInquiryParticipant(ctx, inquiryId, user._id);
    if (!participant) return null;

    const listing = await ctx.db.get(participant.inquiry.listingId);
    if (!listing) return null;

    return {
      role: participant.role,
      status: participant.inquiry.status,
      listingTitle: listing.title,
    };
  },
});
