import { v } from "convex/values";

import type { TServiceInquiryDetail, TServiceInquiryOfferResult } from "./helpers";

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

export const getServiceInquiryOfferInternal = internalQuery({
  args: {
    walletAddress: v.string(),
    inquiryId: v.string(),
  },
  handler: async (
    ctx,
    { walletAddress, inquiryId },
  ): Promise<TServiceInquiryOfferResult | null> => {
    const user = await findUserByWallet(ctx, sanitizeUserWalletAddress(walletAddress));
    if (!user) throw new ForbiddenError("A valid Highrable session is required.");

    const participant = await findServiceInquiryParticipant(ctx, inquiryId, user._id);
    if (!participant) return null;

    const listing = await ctx.db.get(participant.inquiry.listingId);
    if (!listing) return null;

    const offer = await ctx.db
      .query("serviceOffers")
      .withIndex("by_inquiryId", (q) => q.eq("inquiryId", participant.inquiry._id))
      .unique();
    if (!offer) {
      return { status: participant.inquiry.status, offer: null };
    }

    const storedVersions = await ctx.db
      .query("serviceOfferVersions")
      .withIndex("by_offerId_versionNumber", (q) => q.eq("offerId", offer._id))
      .collect();
    if (!storedVersions.some((version) => version.versionNumber === offer.currentVersion)) {
      throw new Error("The current service offer version is missing.");
    }

    const versions = storedVersions
      .sort((left, right) => left.versionNumber - right.versionNumber)
      .map((version) => ({
        versionNumber: version.versionNumber,
        terms: version.terms,
        proposedByUserId: version.proposedByUserId,
        proposedAt: version.proposedAt,
        ...(version.decision
          ? {
              decision: {
                status: version.decision.status,
                decidedByUserId: version.decision.decidedByUserId,
                decidedAt: version.decision.decidedAt,
              },
            }
          : {}),
      }));

    return {
      status: participant.inquiry.status,
      offer: {
        offerId: offer._id,
        currentVersion: offer.currentVersion,
        ...(offer.acceptedVersion !== undefined ? { acceptedVersion: offer.acceptedVersion } : {}),
        versions,
      },
    };
  },
});
