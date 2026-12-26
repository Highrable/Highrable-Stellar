import { v } from "convex/values";

import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

import { mutation } from "../_generated/server";
import { BadRequestError, ForbiddenError, NotFoundError } from "../_shared/errors";
import {
  assertConversationParticipant,
  getOrCreateConversationForResolvedParent,
  getConversationOrThrow,
  resolveServiceInquiryConversationParent,
} from "../conversations/helpers";
import { findUserByWallet, sanitizeUserWalletAddress } from "../users/helpers";
import { requireVerifiedWallet } from "./auth";
import { serviceListingCategoryValidator } from "./schema";

const TITLE_MIN = 5;
const TITLE_MAX = 80;
const DESCRIPTION_MIN = 20;
const DESCRIPTION_MAX = 2000;

function sanitizeListingText(titleInput: string, descriptionInput: string) {
  const title = titleInput.trim().replace(/\s+/g, " ");
  if (title.length < TITLE_MIN || title.length > TITLE_MAX) {
    throw new BadRequestError(`Title must be ${TITLE_MIN} to ${TITLE_MAX} characters.`);
  }

  const description = descriptionInput.trim();
  if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX) {
    throw new BadRequestError(
      `Description must be ${DESCRIPTION_MIN} to ${DESCRIPTION_MAX.toLocaleString("en-US")} characters.`,
    );
  }

  return { title, description };
}

async function requireListingUser(ctx: Parameters<typeof findUserByWallet>[0], wallet: string) {
  const user = await findUserByWallet(ctx, sanitizeUserWalletAddress(wallet));
  if (!user) throw new ForbiddenError("A valid Highrable session is required.");
  return user;
}

async function requireOwnedListing(
  ctx: MutationCtx,
  walletAddress: string,
  listingId: Id<"serviceListings">,
) {
  const user = await requireListingUser(ctx, walletAddress);
  const listing = await ctx.db.get(listingId);
  if (!listing || listing.ownerId !== user._id) {
    throw new NotFoundError("Service listing not found.");
  }
  return listing;
}

export const createServiceListingDraft = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    title: v.string(),
    description: v.string(),
    category: serviceListingCategoryValidator,
  },
  handler: async (ctx, args): Promise<Id<"serviceListings">> => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    const { title, description } = sanitizeListingText(args.title, args.description);
    const user = await requireListingUser(ctx, walletAddress);
    if (!user.onboardingCompletedAt) {
      throw new BadRequestError("Complete onboarding before using this action.");
    }

    const now = Date.now();
    return await ctx.db.insert("serviceListings", {
      ownerId: user._id,
      title,
      description,
      category: args.category,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateOwnedServiceListing = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    listingId: v.id("serviceListings"),
    title: v.string(),
    description: v.string(),
    category: serviceListingCategoryValidator,
  },
  handler: async (ctx, args): Promise<Id<"serviceListings">> => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    const { title, description } = sanitizeListingText(args.title, args.description);
    await requireOwnedListing(ctx, walletAddress, args.listingId);

    await ctx.db.patch(args.listingId, {
      title,
      description,
      category: args.category,
      updatedAt: Date.now(),
    });
    return args.listingId;
  },
});

const publicationArgs = {
  sessionToken: v.optional(v.string()),
  listingId: v.id("serviceListings"),
};

export const publishOwnedServiceListing = mutation({
  args: publicationArgs,
  returns: v.object({ listingId: v.id("serviceListings"), status: v.literal("published") }),
  handler: async (ctx, { sessionToken, listingId }) => {
    const walletAddress = await requireVerifiedWallet(sessionToken);
    const listing = await requireOwnedListing(ctx, walletAddress, listingId);
    const status = "published" as const;

    if (listing.status !== status) {
      sanitizeListingText(listing.title, listing.description);
      const now = Date.now();
      await ctx.db.patch(listingId, { status, publishedAt: now, updatedAt: now });
    }
    return { listingId, status };
  },
});

export const unpublishOwnedServiceListing = mutation({
  args: publicationArgs,
  returns: v.object({ listingId: v.id("serviceListings"), status: v.literal("draft") }),
  handler: async (ctx, { sessionToken, listingId }) => {
    const walletAddress = await requireVerifiedWallet(sessionToken);
    const listing = await requireOwnedListing(ctx, walletAddress, listingId);
    const status = "draft" as const;

    if (listing.status !== status) {
      await ctx.db.patch(listingId, { status, publishedAt: undefined, updatedAt: Date.now() });
    }
    return { listingId, status };
  },
});

export const requestServiceListing = mutation({
  args: {
    sessionToken: v.optional(v.string()),
    listingId: v.id("serviceListings"),
  },
  returns: v.id("serviceInquiries"),
  handler: async (ctx, { sessionToken, listingId }): Promise<Id<"serviceInquiries">> => {
    const walletAddress = await requireVerifiedWallet(sessionToken);
    const client = await requireListingUser(ctx, walletAddress);
    if (!client.onboardingCompletedAt) {
      throw new BadRequestError("Complete onboarding before using this action.");
    }

    const listing = await ctx.db.get(listingId);
    if (!listing || listing.status !== "published") {
      throw new NotFoundError("Service listing not found.");
    }
    if (listing.ownerId === client._id) {
      throw new ForbiddenError("You cannot request your own service listing.");
    }

    const existingInquiry = await ctx.db
      .query("serviceInquiries")
      .withIndex("by_listingId_clientId", (q) =>
        q.eq("listingId", listingId).eq("clientId", client._id),
      )
      .unique();
    const inquiryId =
      existingInquiry?._id ??
      (await ctx.db.insert("serviceInquiries", {
        listingId,
        clientId: client._id,
        freelancerId: listing.ownerId,
        status: "open",
      }));

    const parent = await resolveServiceInquiryConversationParent(ctx, inquiryId);
    if (!parent) throw new NotFoundError("Conversation not found.");

    const conversationId = await getOrCreateConversationForResolvedParent(ctx, {
      resolved: parent.resolved,
      createdByWallet: walletAddress,
      createdByWalletType: client.walletType,
    });
    const conversation = await getConversationOrThrow(ctx, conversationId);
    await assertConversationParticipant(ctx, conversation, {
      userId: client._id,
      walletAddress,
    });

    return inquiryId;
  },
});
