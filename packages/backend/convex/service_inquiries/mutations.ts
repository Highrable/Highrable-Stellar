import { v } from "convex/values";

import { mutation } from "../_generated/server";
import { BadRequestError, ForbiddenError, NotFoundError } from "../_shared/errors";
import {
  getConversationByParent,
  isCanonicalServiceInquiryConversation,
} from "../conversations/helpers";
import { requireVerifiedWallet } from "../service_listings/auth";
import { findUserByWallet, sanitizeUserWalletAddress } from "../users/helpers";
import { findServiceInquiryParticipant } from "./helpers";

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
