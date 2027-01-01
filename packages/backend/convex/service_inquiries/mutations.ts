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
    expectedVersion: v.optional(v.number()),
    terms: serviceOfferTermsValidator,
  },
  returns: v.object({
    inquiryId: v.id("serviceInquiries"),
    offerId: v.id("serviceOffers"),
    versionNumber: v.number(),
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
      const previousProposal = await ctx.db
        .query("serviceOfferVersions")
        .withIndex("by_offerId_proposalOperationId", (q) =>
          q.eq("offerId", existingOffer._id).eq("proposalOperationId", operationId),
        )
        .unique();
      if (
        previousProposal &&
        previousProposal.proposedByUserId === user._id &&
        args.expectedVersion ===
          (previousProposal.versionNumber === 1 ? undefined : previousProposal.versionNumber - 1) &&
        serviceOfferTermsMatch(previousProposal.terms, args.terms)
      ) {
        return {
          inquiryId: inquiry._id,
          offerId: existingOffer._id,
          versionNumber: previousProposal.versionNumber,
          proposedAt: previousProposal.proposedAt,
          status: "offer_sent" as const,
        };
      }
      if (previousProposal) {
        throw new ConflictError("The proposal operation ID was already used with different terms.");
      }

      if (
        !Number.isSafeInteger(args.expectedVersion) ||
        args.expectedVersion === undefined ||
        args.expectedVersion <= 0 ||
        args.expectedVersion !== existingOffer.currentVersion
      ) {
        throw new ConflictError(
          "The service offer version changed. Refresh before proposing again.",
        );
      }

      const currentVersion = await ctx.db
        .query("serviceOfferVersions")
        .withIndex("by_offerId_versionNumber", (q) =>
          q.eq("offerId", existingOffer._id).eq("versionNumber", existingOffer.currentVersion),
        )
        .unique();
      if (!currentVersion || existingOffer.currentVersion >= Number.MAX_SAFE_INTEGER) {
        throw new ConflictError("The current service offer version is unavailable.");
      }

      const canRevisePendingOffer =
        inquiry.status === "offer_sent" && currentVersion.decision === undefined;
      const canReproposeDeclinedOffer =
        inquiry.status === "open" && currentVersion.decision?.status === "declined";
      if (!canRevisePendingOffer && !canReproposeDeclinedOffer) {
        throw new BadRequestError("This service inquiry cannot receive a new offer version.");
      }

      const proposedAt = Date.now();
      const terms = validateAndNormalizeServiceOfferTerms(args.terms, proposedAt);
      const versionNumber = existingOffer.currentVersion + 1;
      await ctx.db.insert("serviceOfferVersions", {
        offerId: existingOffer._id,
        versionNumber,
        terms,
        proposedByUserId: user._id,
        proposedAt,
        proposalOperationId: operationId,
      });
      await ctx.db.patch(existingOffer._id, { currentVersion: versionNumber });
      await ctx.db.patch(inquiry._id, { status: "offer_sent" });

      return {
        inquiryId: inquiry._id,
        offerId: existingOffer._id,
        versionNumber,
        proposedAt,
        status: "offer_sent" as const,
      };
    }

    if (inquiry.status !== "open") {
      throw new BadRequestError("Only open service inquiries can receive a first offer.");
    }
    if (args.expectedVersion !== undefined) {
      throw new ConflictError("A first service offer must not include an expected version.");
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

export const decideServiceInquiryOffer = mutation({
  args: {
    inquiryId: v.string(),
    offerId: v.string(),
    sessionToken: v.string(),
    operationId: v.string(),
    expectedVersion: v.number(),
    decision: v.union(v.literal("accepted"), v.literal("declined")),
  },
  returns: v.object({
    inquiryId: v.id("serviceInquiries"),
    offerId: v.id("serviceOffers"),
    versionNumber: v.number(),
    decision: v.union(v.literal("accepted"), v.literal("declined")),
    decidedAt: v.number(),
    status: v.union(v.literal("accepted"), v.literal("open")),
  }),
  handler: async (ctx, args) => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    const user = await findUserByWallet(ctx, sanitizeUserWalletAddress(walletAddress));
    if (!user) throw new ForbiddenError("A valid Highrable session is required.");

    const participant = await findServiceInquiryParticipant(ctx, args.inquiryId, user._id);
    if (!participant) throw new NotFoundError("Service inquiry not found.");
    const { inquiry } = participant;

    const listing = await ctx.db.get(inquiry.listingId);
    if (!listing) throw new NotFoundError("Service inquiry not found.");

    const offerId = ctx.db.normalizeId("serviceOffers", args.offerId);
    const offer = offerId ? await ctx.db.get(offerId) : null;
    if (!offer || offer.inquiryId !== inquiry._id) {
      throw new NotFoundError("Service inquiry not found.");
    }

    if (participant.role !== "client") {
      throw new ForbiddenError("Only the assigned client can decide an offer.");
    }

    const operationId = args.operationId.trim();
    if (!operationId) throw new BadRequestError("Operation ID is required.");
    if (!Number.isSafeInteger(args.expectedVersion) || args.expectedVersion <= 0) {
      throw new BadRequestError("A positive safe-integer offer version is required.");
    }

    const previousDecision = await ctx.db
      .query("serviceOfferVersions")
      .withIndex("by_offerId_decisionOperationId", (q) =>
        q.eq("offerId", offer._id).eq("decision.operationId", operationId),
      )
      .unique();
    if (previousDecision) {
      const storedDecision = previousDecision.decision;
      if (
        storedDecision?.decidedByUserId === user._id &&
        previousDecision.versionNumber === args.expectedVersion &&
        storedDecision.status === args.decision
      ) {
        return {
          inquiryId: inquiry._id,
          offerId: offer._id,
          versionNumber: previousDecision.versionNumber,
          decision: storedDecision.status,
          decidedAt: storedDecision.decidedAt,
          status: storedDecision.status === "accepted" ? ("accepted" as const) : ("open" as const),
        };
      }
      throw new ConflictError("The decision operation ID was already used with different data.");
    }

    if (args.expectedVersion !== offer.currentVersion) {
      throw new ConflictError("The service offer version changed. Refresh before deciding.");
    }
    if (inquiry.status !== "offer_sent") {
      throw new BadRequestError("Only a pending offer can be decided.");
    }

    const currentVersion = await ctx.db
      .query("serviceOfferVersions")
      .withIndex("by_offerId_versionNumber", (q) =>
        q.eq("offerId", offer._id).eq("versionNumber", offer.currentVersion),
      )
      .unique();
    if (!currentVersion || currentVersion.decision !== undefined) {
      throw new ConflictError("The current service offer version is no longer pending.");
    }

    const decidedAt = Date.now();
    await ctx.db.patch(currentVersion._id, {
      decision: {
        status: args.decision,
        decidedByUserId: user._id,
        decidedAt,
        operationId,
      },
    });

    const status = args.decision === "accepted" ? ("accepted" as const) : ("open" as const);
    if (args.decision === "accepted") {
      await ctx.db.patch(offer._id, { acceptedVersion: currentVersion.versionNumber });
    }
    await ctx.db.patch(inquiry._id, { status });

    return {
      inquiryId: inquiry._id,
      offerId: offer._id,
      versionNumber: currentVersion.versionNumber,
      decision: args.decision,
      decidedAt,
      status,
    };
  },
});
