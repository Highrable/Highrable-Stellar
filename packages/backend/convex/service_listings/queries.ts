import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";

import { internalQuery, query } from "../_generated/server";
import { BadRequestError, ForbiddenError } from "../_shared/errors";
import { findUserByWallet, sanitizeUserWalletAddress } from "../users/helpers";
import { serviceListingCategoryValidator } from "./schema";

const MAX_PAGE_SIZE = 50;

function requireValidPageSize(numItems: number): void {
  if (!Number.isInteger(numItems) || numItems <= 0 || numItems > MAX_PAGE_SIZE) {
    throw new BadRequestError("Page size must be a positive integer of 50 or less.");
  }
}

export const listPublishedListings = query({
  args: {
    paginationOpts: paginationOptsValidator,
    search: v.optional(v.string()),
    category: v.optional(serviceListingCategoryValidator),
  },
  handler: async (ctx, args) => {
    requireValidPageSize(args.paginationOpts.numItems);

    const search = args.search?.trim();
    const results = search
      ? await ctx.db
          .query("serviceListings")
          .withSearchIndex("search_title", (q) => {
            const searchQuery = q.search("title", search).eq("status", "published");
            return args.category ? searchQuery.eq("category", args.category) : searchQuery;
          })
          .paginate(args.paginationOpts)
      : await (
          args.category
            ? ctx.db
                .query("serviceListings")
                .withIndex("by_status_category_publishedAt", (q) =>
                  q.eq("status", "published").eq("category", args.category!),
                )
            : ctx.db
                .query("serviceListings")
                .withIndex("by_status_publishedAt", (q) => q.eq("status", "published"))
        )
          .order("desc")
          .paginate(args.paginationOpts);

    return {
      ...results,
      page: results.page.map(({ _id, title, category, publishedAt }) => ({
        _id,
        title,
        category,
        ...(publishedAt === undefined ? {} : { publishedAt }),
      })),
    };
  },
});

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
