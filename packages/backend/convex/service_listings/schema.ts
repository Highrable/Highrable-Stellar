import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";

import { createStringEnum } from "../_shared/enum";

const serviceListingCategoryEnum = createStringEnum([
  "development",
  "design",
  "writing",
  "marketing",
  "other",
] as const);

const serviceListingStatusEnum = createStringEnum(["draft", "published"] as const);

export const SERVICE_LISTING_CATEGORIES = serviceListingCategoryEnum.map;
export const serviceListingCategoryValidator = serviceListingCategoryEnum.validator;
export const SERVICE_LISTING_STATUSES = serviceListingStatusEnum.map;
export const serviceListingStatusValidator = serviceListingStatusEnum.validator;

export type TServiceListingCategory = Infer<typeof serviceListingCategoryValidator>;
export type TServiceListingStatus = Infer<typeof serviceListingStatusValidator>;

export default defineTable({
  ownerId: v.id("users"),
  title: v.string(),
  description: v.string(),
  category: serviceListingCategoryValidator,
  status: serviceListingStatusValidator,
  publishedAt: v.optional(v.number()),
  createdAt: v.number(),
  updatedAt: v.number(),
})
  .index("by_ownerId", ["ownerId"])
  .index("by_status_publishedAt", ["status", "publishedAt"])
  .index("by_status_category_publishedAt", ["status", "category", "publishedAt"])
  .searchIndex("search_title", {
    searchField: "title",
    filterFields: ["status", "category"],
  });
