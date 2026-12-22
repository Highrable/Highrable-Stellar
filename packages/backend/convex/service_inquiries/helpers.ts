import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { TServiceInquiryStatus } from "./schema";

export type TServiceInquiryParticipantRole = "client" | "freelancer";

export type TServiceInquiryDetail = {
  role: TServiceInquiryParticipantRole;
  status: TServiceInquiryStatus;
  listingTitle: string;
};

export async function findServiceInquiryParticipant(
  ctx: QueryCtx,
  inquiryId: string,
  viewerId: Id<"users">,
) {
  const normalizedId = ctx.db.normalizeId("serviceInquiries", inquiryId);
  if (!normalizedId) return null;

  const inquiry = await ctx.db.get(normalizedId);
  if (!inquiry) return null;

  const role: TServiceInquiryParticipantRole | null =
    inquiry.clientId === viewerId
      ? "client"
      : inquiry.freelancerId === viewerId
        ? "freelancer"
        : null;
  if (!role) return null;

  return { inquiry, role };
}
