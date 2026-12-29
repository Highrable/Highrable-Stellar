import { v } from "convex/values";

import { mutation } from "../_generated/server";
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from "../_shared/errors";
import {
  getConversationByParent,
  isCanonicalServiceInquiryConversation,
} from "../conversations/helpers";
import { requireVerifiedWallet } from "../service_listings/auth";
import { findUserByWallet, sanitizeUserWalletAddress } from "../users/helpers";
import { findServiceInquiryParticipant } from "./helpers";
import { serviceOfferTermsMatch, validateAndNormalizeServiceOfferTerms } from "./offerTerms";
import { serviceOfferTermsValidator } from "./schema";

export const closeServiceInquiry = mutation({
  args: {
    inquiryId: v.string(),
    sessionToken: v.string(),
  },
  returns: v.object({
    inquiryId: v.id("serviceInquiries"),
    status: v.literal("closed"),
  }),
  handler: async (ctx, args) => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    const user = await findUserByWallet(ctx, sanitizeUserWalletAddress(walletAddress));
    if (!user) throw new ForbiddenError("A valid Highrable session is required.");

    const participant = await findServiceInquiryParticipant(ctx, args.inquiryId, user._id);
    if (!participant) throw new NotFoundError("Service inquiry not found.");
    const { inquiry } = participant;

    if (inquiry.status === "offer_sent" || inquiry.status === "accepted") {
      throw new BadRequestError("Service inquiries with an active offer cannot be closed here.");
    }

    const conversation = await getConversationByParent(ctx, "service_inquiry", String(inquiry._id));
    if (
      conversation &&
      !(await isCanonicalServiceInquiryConversation(ctx, conversation, user._id))
    ) {
      throw new NotFoundError("Service inquiry not found.");
    }

    if (inquiry.status === "closed" && (!conversation || conversation.status === "locked")) {
      return { inquiryId: inquiry._id, status: "closed" as const };
    }

    if (inquiry.status !== "closed") {
      await ctx.db.patch(inquiry._id, { status: "closed" });
    }
    if (conversation && conversation.status !== "locked") {
      await ctx.db.patch(conversation._id, { status: "locked", updatedAt: Date.now() });
    }

    return { inquiryId: inquiry._id, status: "closed" as const };
  },
});

export const proposeServiceInquiryOffer = mutation({
  args: {
    inquiryId: v.string(),
    sessionToken: v.string(),
    operationId: v.string(),
    terms: serviceOfferTermsValidator,
  },
  returns: v.object({
    inquiryId: v.id("serviceInquiries"),
    offerId: v.id("serviceOffers"),
    versionNumber: v.literal(1),
    proposedAt: v.number(),
    status: v.literal("offer_sent"),
  }),
  handler: async (ctx, args) => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    const user = await findUserByWallet(ctx, sanitizeUserWalletAddress(walletAddress));
    if (!user) throw new ForbiddenError("A valid Highrable session is required.");

    const inquiryId = ctx.db.normalizeId("serviceInquiries", args.inquiryId);
    const inquiry = inquiryId ? await ctx.db.get(inquiryId) : null;
    if (!inquiry) throw new NotFoundError("Service inquiry not found.");
    if (inquiry.freelancerId !== user._id) {
      if (inquiry.clientId === user._id) {
        throw new ForbiddenError("Only the assigned freelancer can propose an offer.");
      }
      throw new NotFoundError("Service inquiry not found.");
    }

    const listing = await ctx.db.get(inquiry.listingId);
    if (!listing) throw new NotFoundError("Service inquiry not found.");

    const operationId = args.operationId.trim();
    if (!operationId) throw new BadRequestError("Operation ID is required.");

    const existingOffer = await ctx.db
      .query("serviceOffers")
      .withIndex("by_inquiryId", (q) => q.eq("inquiryId", inquiry._id))
      .unique();
    if (existingOffer) {
      const originalProposal = await ctx.db
        .query("serviceOfferVersions")
        .withIndex("by_offerId_versionNumber", (q) =>
          q.eq("offerId", existingOffer._id).eq("versionNumber", 1),
        )
        .unique();
      if (
        originalProposal &&
        originalProposal.proposedByUserId === user._id &&
        originalProposal.proposalOperationId.trim() === operationId &&
        serviceOfferTermsMatch(originalProposal.terms, args.terms)
      ) {
        return {
          inquiryId: inquiry._id,
          offerId: existingOffer._id,
          versionNumber: 1 as const,
          proposedAt: originalProposal.proposedAt,
          status: "offer_sent" as const,
        };
      }
      throw new ConflictError("A different offer proposal already exists for this inquiry.");
    }

    if (inquiry.status !== "open") {
      throw new BadRequestError("Only open service inquiries can receive a first offer.");
    }

    const proposedAt = Date.now();
    const terms = validateAndNormalizeServiceOfferTerms(args.terms, proposedAt);
    const offerId = await ctx.db.insert("serviceOffers", {
      inquiryId: inquiry._id,
      currentVersion: 1,
    });
    await ctx.db.insert("serviceOfferVersions", {
      offerId,
      versionNumber: 1,
      terms,
      proposedByUserId: user._id,
      proposedAt,
      proposalOperationId: operationId,
    });
    await ctx.db.patch(inquiry._id, { status: "offer_sent" });

    return {
      inquiryId: inquiry._id,
      offerId,
      versionNumber: 1 as const,
      proposedAt,
      status: "offer_sent" as const,
    };
  },
});
