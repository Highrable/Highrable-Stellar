import { v } from "convex/values";

import type { TServiceInquiryDetail, TServiceInquiryOfferResult } from "./helpers";

import { internalQuery } from "../_generated/server";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../_shared/errors";
import { findUserByWallet, sanitizeUserWalletAddress } from "../users/helpers";
import { findServiceInquiryParticipant } from "./helpers";
import { serviceOfferTermsMatchExactly } from "./offerTerms";
import { serviceOfferTermsValidator } from "./schema";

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

export const requireAcceptedServiceOfferVersion = internalQuery({
  args: {
    inquiryId: v.id("serviceInquiries"),
    listingId: v.id("serviceListings"),
    offerId: v.id("serviceOffers"),
    clientId: v.id("users"),
    freelancerId: v.id("users"),
    expectedVersion: v.number(),
    expectedTerms: serviceOfferTermsValidator,
  },
  handler: async (ctx, args) => {
    const { expectedVersion, expectedTerms } = args;
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion <= 0) {
      throw new BadRequestError("A positive safe-integer offer version is required.");
    }

    const inquiry = await ctx.db.get(args.inquiryId);
    if (
      !inquiry ||
      inquiry.listingId !== args.listingId ||
      inquiry.clientId !== args.clientId ||
      inquiry.freelancerId !== args.freelancerId
    ) {
      throw new NotFoundError("Service inquiry not found.");
    }

    const [listing, client, freelancer, offer] = await Promise.all([
      ctx.db.get(inquiry.listingId),
      ctx.db.get(inquiry.clientId),
      ctx.db.get(inquiry.freelancerId),
      ctx.db
        .query("serviceOffers")
        .withIndex("by_inquiryId", (q) => q.eq("inquiryId", inquiry._id))
        .unique(),
    ]);
    if (!listing || !client || !freelancer || listing.ownerId !== freelancer._id) {
      throw new NotFoundError("Service inquiry listing or participants not found.");
    }
    if (!offer || offer._id !== args.offerId) {
      throw new NotFoundError("Service inquiry offer not found.");
    }

    if (inquiry.status !== "accepted") {
      throw new ConflictError("The service inquiry is not accepted.");
    }
    if (offer.currentVersion !== expectedVersion || offer.acceptedVersion !== expectedVersion) {
      throw new ConflictError("The current accepted service offer version does not match.");
    }

    const version = await ctx.db
      .query("serviceOfferVersions")
      .withIndex("by_offerId_versionNumber", (q) =>
        q.eq("offerId", offer._id).eq("versionNumber", expectedVersion),
      )
      .unique();
    if (!version || version.proposedByUserId !== freelancer._id) {
      throw new NotFoundError("Service offer proposal not found.");
    }
    if (version.decision?.status !== "accepted") {
      throw new ConflictError("The service offer version is not accepted.");
    }
    if (version.decision.decidedByUserId !== client._id) {
      throw new NotFoundError("Service offer client decision not found.");
    }
    if (!serviceOfferTermsMatchExactly(version.terms, expectedTerms)) {
      throw new ConflictError("The accepted service offer terms do not match.");
    }

    return {
      inquiryId: inquiry._id,
      listingId: listing._id,
      offerId: offer._id,
      clientId: client._id,
      freelancerId: freelancer._id,
      versionNumber: version.versionNumber,
      terms: version.terms,
    };
  },
});
