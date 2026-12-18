import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import { internalQuery } from "../_generated/server";
import { ForbiddenError } from "../_shared/errors";
import { findUserByWallet, sanitizeUserWalletAddress } from "../users/helpers";

export const listOwnedListingsInternal = internalQuery({
  args: {
    walletAddress: v.string(),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const walletAddress = sanitizeUserWalletAddress(args.walletAddress);
    const user = await findUserByWallet(ctx, walletAddress);
    if (!user) throw new ForbiddenError("A valid Highrable session is required.");

    return await ctx.db
      .query("serviceListings")
      .withIndex("by_ownerId", (q) => q.eq("ownerId", user._id))
      .order("desc")
      .paginate(args.paginationOpts);
  },
});

export const getOwnedListingForEditInternal = internalQuery({
  args: {
    walletAddress: v.string(),
    listingId: v.id("serviceListings"),
  },
  handler: async (ctx, args) => {
    const walletAddress = sanitizeUserWalletAddress(args.walletAddress);
    const user = await findUserByWallet(ctx, walletAddress);
    if (!user) throw new ForbiddenError("A valid Highrable session is required.");

    const listing = await ctx.db.get(args.listingId);
    return listing?.ownerId === user._id ? listing : null;
  },
});
