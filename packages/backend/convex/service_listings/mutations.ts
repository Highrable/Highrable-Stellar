import { v } from "convex/values";

import type { Id } from "../_generated/dataModel";

import { mutation } from "../_generated/server";
import { BadRequestError, ForbiddenError, NotFoundError } from "../_shared/errors";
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
    const user = await requireListingUser(ctx, walletAddress);
    const listing = await ctx.db.get(args.listingId);
    if (!listing || listing.ownerId !== user._id) {
      throw new NotFoundError("Service listing not found.");
    }

    await ctx.db.patch(args.listingId, {
      title,
      description,
      category: args.category,
      updatedAt: Date.now(),
    });
    return args.listingId;
  },
});
