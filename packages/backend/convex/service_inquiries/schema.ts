import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

import { createStringEnum } from "../_shared/enum";

const serviceInquiryStatusEnum = createStringEnum([
  "open",
  "offer_sent",
  "accepted",
  "closed",
] as const);

export const serviceInquiryStatusValidator = serviceInquiryStatusEnum.validator;

export type TServiceInquiryStatus = Infer<typeof serviceInquiryStatusValidator>;

export default defineTable({
  listingId: v.id("serviceListings"),
  clientId: v.id("users"),
  freelancerId: v.id("users"),
  status: serviceInquiryStatusValidator,
}).index("by_listingId_clientId", ["listingId", "clientId"]);
