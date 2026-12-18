import {
  makeFunctionReference,
  paginationOptsValidator,
  type PaginationResult,
} from "convex/server";
import { v, type Infer } from "convex/values";

import type { Doc } from "../_generated/dataModel";

import { action } from "../_generated/server";
import { BadRequestError, ForbiddenError } from "../_shared/errors";
import { verifyToken } from "../newsfeed/auth";

const MAX_PAGE_SIZE = 50;

type TListingPaginationOptions = Infer<typeof paginationOptsValidator>;

const listOwnedListingsRef = makeFunctionReference<
  "query",
  { walletAddress: string; paginationOpts: TListingPaginationOptions },
  PaginationResult<Doc<"serviceListings">>
>("service_listings/queries:listOwnedListingsInternal");

const getOwnedListingForEditRef = makeFunctionReference<
  "query",
  { walletAddress: string; listingId: Doc<"serviceListings">["_id"] },
  Doc<"serviceListings"> | null
>("service_listings/queries:getOwnedListingForEditInternal");

function requireValidPageSize(numItems: number): void {
  if (!Number.isInteger(numItems) || numItems <= 0 || numItems > MAX_PAGE_SIZE) {
    throw new BadRequestError("Page size must be a positive integer of 50 or less.");
  }
}

async function requireVerifiedWallet(sessionToken: string | undefined): Promise<string> {
  if (!sessionToken?.trim()) {
    throw new ForbiddenError("A valid Highrable session is required.");
  }
  try {
    return await verifyToken(sessionToken);
  } catch {
    throw new ForbiddenError("A valid Highrable session is required.");
  }
}

export const listOwnedListings = action({
  args: {
    sessionToken: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args): Promise<PaginationResult<Doc<"serviceListings">>> => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    requireValidPageSize(args.paginationOpts.numItems);
    return await ctx.runQuery(listOwnedListingsRef, {
      walletAddress,
      paginationOpts: args.paginationOpts,
    });
  },
});

export const getOwnedListingForEdit = action({
  args: {
    sessionToken: v.optional(v.string()),
    listingId: v.id("serviceListings"),
  },
  handler: async (ctx, args): Promise<Doc<"serviceListings"> | null> => {
    const walletAddress = await requireVerifiedWallet(args.sessionToken);
    return await ctx.runQuery(getOwnedListingForEditRef, {
      walletAddress,
      listingId: args.listingId,
    });
  },
});
