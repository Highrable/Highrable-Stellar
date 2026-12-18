import { defineTable } from "convex/server";
import { v } from "convex/values";

export default defineTable({
  listingId: v.id("serviceListings"),
  clientId: v.id("users"),
  freelancerId: v.id("users"),
  status: v.literal("open"),
}).index("by_listingId_clientId", ["listingId", "clientId"]);
