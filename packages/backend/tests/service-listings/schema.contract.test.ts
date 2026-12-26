import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";

import type { Doc, Id } from "../../convex/_generated/dataModel";
import type { TServiceInquiryStatus } from "../../convex/service_inquiries/schema";
import type {
  TServiceListingCategory,
  TServiceListingStatus,
} from "../../convex/service_listings/schema";

import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";

const CATEGORIES = ["development", "design", "writing", "marketing", "other"] as const;
const STATUSES = ["draft", "published"] as const;
const INQUIRY_STATUSES = [
  "open",
  "offer_sent",
  "accepted",
  "closed",
] as const satisfies readonly TServiceInquiryStatus[];

const walletAddress = (suffix: string) => `G${suffix.padEnd(55, "A").slice(0, 55)}`;

async function seedUsers(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const owners = [];
    for (const suffix of ["A", "B", "C"]) {
      const userId = await ctx.db.insert("users", {
        walletAddress: walletAddress(suffix),
        createdAt: 1_768_000_000_000,
      });
      owners.push(userId);
    }
    return owners;
  });
}

describe("service listing schema contracts", () => {
  it("stores a draft with typed listing and owner IDs", async () => {
    const t = convexTest(schema, modules);
    const [ownerId] = await seedUsers(t);
    const listingId = await t.run(async (ctx) =>
      ctx.db.insert("serviceListings", {
        ownerId: ownerId!,
        title: "Design Systems Audit",
        description: "A plain-text review of a product design system.",
        category: "design",
        status: "draft",
        createdAt: 1_768_000_000_000,
        updatedAt: 1_768_000_000_000,
      }),
    );

    const typedListingId: Id<"serviceListings"> = listingId;
    const stored = await t.run((ctx) => ctx.db.get("serviceListings", typedListingId));
    expect(stored).not.toBeNull();

    const typedListing: Doc<"serviceListings"> = stored!;
    const typedOwnerId: Id<"users"> = typedListing.ownerId;
    expect(typedListing._id).toBe(listingId);
    expect(typedOwnerId).toBe(ownerId);
    expect(typedListing.status).toBe("draft");
    expect(typedListing.publishedAt).toBeUndefined();
  });

  it.each(STATUSES)("accepts the %s status", async (status) => {
    const t = convexTest(schema, modules);
    const [ownerId] = await seedUsers(t);

    const id = await t.run((ctx) =>
      ctx.db.insert("serviceListings", {
        ownerId: ownerId!,
        title: `Status ${status}`,
        description: "A service listing description long enough for the fixture.",
        category: "other",
        status,
        ...(status === "published" ? { publishedAt: 1_768_000_000_000 } : {}),
        createdAt: 1_768_000_000_000,
        updatedAt: 1_768_000_000_000,
      }),
    );
    expect(id).toBeDefined();
  });

  it("rejects invalid status, category, missing owner, and a wrong-table owner ID", async () => {
    const t = convexTest(schema, modules);
    const [ownerId] = await seedUsers(t);
    const wrongTableOwnerId = await t.run((ctx) =>
      ctx.db.insert("waitlistEntries", {
        email: "service-listing-schema@example.test",
        normalizedEmail: "service-listing-schema@example.test",
        createdAt: 1_768_000_000_000,
      }),
    );

    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceListings", {
          ownerId: ownerId!,
          title: "Invalid status",
          description: "A service listing description long enough for the fixture.",
          category: "design",
          status: "archived" as never,
          createdAt: 1_768_000_000_000,
          updatedAt: 1_768_000_000_000,
        }),
      ),
    ).rejects.toThrow();

    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceListings", {
          ownerId: ownerId!,
          title: "Invalid category",
          description: "A service listing description long enough for the fixture.",
          category: "consulting" as never,
          status: "draft",
          createdAt: 1_768_000_000_000,
          updatedAt: 1_768_000_000_000,
        }),
      ),
    ).rejects.toThrow();

    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceListings", {
          title: "Missing owner",
          description: "A service listing description long enough for the fixture.",
          category: "design",
          status: "draft",
          createdAt: 1_768_000_000_000,
          updatedAt: 1_768_000_000_000,
        } as never),
      ),
    ).rejects.toThrow();

    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceListings", {
          ownerId: wrongTableOwnerId as unknown as Id<"users">,
          title: "Wrong table owner",
          description: "A service listing description long enough for the fixture.",
          category: "design",
          status: "draft",
          createdAt: 1_768_000_000_000,
          updatedAt: 1_768_000_000_000,
        }),
      ),
    ).rejects.toThrow();
  });

  it("uses the owner, published browse, and category browse indexes", async () => {
    const t = convexTest(schema, modules);
    const [ada, ben, cara] = await seedUsers(t);

    const seeded = await t.run(async (ctx) => {
      const insert = (
        ownerId: Id<"users">,
        title: string,
        category: TServiceListingCategory,
        status: TServiceListingStatus,
        publishedAt?: number,
      ) =>
        ctx.db.insert("serviceListings", {
          ownerId,
          title,
          description: `${title} service description for deterministic schema fixtures.`,
          category,
          status,
          ...(publishedAt === undefined ? {} : { publishedAt }),
          createdAt: 1_768_000_000_000,
          updatedAt: 1_768_000_000_000,
        });

      return {
        adaDesign: await insert(ada!, "Design Systems Audit", "design", "published", 100),
        adaWriting: await insert(ada!, "Writing Portfolio Review", "writing", "published", 300),
        adaDraft: await insert(ada!, "Draft Design Review", "design", "draft"),
        benDesign: await insert(ben!, "Design Prototype Build", "design", "published", 200),
        caraDevelopment: await insert(cara!, "Development Sprint", "development", "published", 150),
      };
    });

    const byOwner = await t.run((ctx) =>
      ctx.db
        .query("serviceListings")
        .withIndex("by_ownerId", (q) => q.eq("ownerId", ada!))
        .collect(),
    );
    expect(byOwner.map((listing) => listing._id).sort()).toEqual(
      [seeded.adaDesign, seeded.adaWriting, seeded.adaDraft].sort(),
    );

    const newestPublished = await t.run((ctx) =>
      ctx.db
        .query("serviceListings")
        .withIndex("by_status_publishedAt", (q) => q.eq("status", "published"))
        .order("desc")
        .collect(),
    );
    expect(newestPublished.map((listing) => listing._id)).toEqual([
      seeded.adaWriting,
      seeded.benDesign,
      seeded.caraDevelopment,
      seeded.adaDesign,
    ]);
    expect(newestPublished.every((listing) => listing.status === "published")).toBe(true);

    const newestDesign = await t.run((ctx) =>
      ctx.db
        .query("serviceListings")
        .withIndex("by_status_category_publishedAt", (q) =>
          q.eq("status", "published").eq("category", "design"),
        )
        .order("desc")
        .collect(),
    );
    expect(newestDesign.map((listing) => listing._id)).toEqual([
      seeded.benDesign,
      seeded.adaDesign,
    ]);
  });

  it("types the title search field and status/category equality filters", async () => {
    const t = convexTest(schema, modules);
    const [ownerId] = await seedUsers(t);
    await t.run((ctx) =>
      ctx.db.insert("serviceListings", {
        ownerId: ownerId!,
        title: "Design Systems Audit",
        description: "A service listing description long enough for the fixture.",
        category: "design",
        status: "published",
        publishedAt: 1_768_000_000_000,
        createdAt: 1_768_000_000_000,
        updatedAt: 1_768_000_000_000,
      }),
    );

    const results = await t.run((ctx) =>
      ctx.db
        .query("serviceListings")
        .withSearchIndex("search_title", (q) =>
          q.search("title", "Design").eq("status", "published").eq("category", "design"),
        )
        .collect(),
    );

    expect(results).toHaveLength(1);
    expect(results[0]?.title).toBe("Design Systems Audit");
  });

  it.each(CATEGORIES)("accepts the %s category", async (category) => {
    const t = convexTest(schema, modules);
    const [ownerId] = await seedUsers(t);
    const listingId = await t.run((ctx) =>
      ctx.db.insert("serviceListings", {
        ownerId: ownerId!,
        title: `Category ${category}`,
        description: "A service listing description long enough for the fixture.",
        category,
        status: "draft",
        createdAt: 1_768_000_000_000,
        updatedAt: 1_768_000_000_000,
      }),
    );
    expect(listingId).toBeDefined();
  });
});

describe("service inquiry schema contracts", () => {
  async function fixture() {
    const t = convexTest(schema, modules);
    const [freelancerId, clientId] = await seedUsers(t);
    const listingId = await t.run((ctx) =>
      ctx.db.insert("serviceListings", {
        ownerId: freelancerId!,
        title: "Design Systems Audit",
        description: "A plain-text review of a product design system.",
        category: "design",
        status: "published",
        publishedAt: 1_768_000_000_000,
        createdAt: 1_768_000_000_000,
        updatedAt: 1_768_000_000_000,
      }),
    );
    return { t, inquiryFields: { listingId, clientId: clientId!, freelancerId: freelancerId! } };
  }

  it.each(INQUIRY_STATUSES)("stores the %s status", async (status) => {
    const { t, inquiryFields } = await fixture();
    const inquiryId = await t.run((ctx) =>
      ctx.db.insert("serviceInquiries", { ...inquiryFields, status }),
    );

    const inquiry = await t.run((ctx) => ctx.db.get(inquiryId));
    expect(inquiry?.status).toBe(status);
  });

  it("rejects an unknown inquiry status", async () => {
    const { t, inquiryFields } = await fixture();
    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceInquiries", { ...inquiryFields, status: "pending" as never }),
      ),
    ).rejects.toThrow(/Validator error:.*"pending"/);
  });

  it("stores an inquiry-linked conversation and message and finds the conversation by parent", async () => {
    const { t, inquiryFields } = await fixture();
    const clientWallet = walletAddress("B");
    const freelancerWallet = walletAddress("A");
    const now = 1_768_000_000_000;
    const { inquiryId, conversationId, messageId } = await t.run(async (ctx) => {
      const inquiryId = await ctx.db.insert("serviceInquiries", {
        ...inquiryFields,
        status: "open",
      });
      const conversationId = await ctx.db.insert("conversations", {
        parentType: "service_inquiry",
        parentId: inquiryId,
        participantWallets: [clientWallet, freelancerWallet],
        clientWallet,
        freelancerWallet,
        status: "active",
        createdByWallet: clientWallet,
        createdAt: now,
        updatedAt: now,
      });
      const messageId = await ctx.db.insert("messages", {
        conversationId,
        parentType: "service_inquiry",
        parentId: inquiryId,
        senderWallet: clientWallet,
        senderWalletType: "external_wallet",
        senderRole: "client",
        kind: "user",
        body: "Can we discuss the audit?",
        attachmentIds: [],
        status: "sent",
        createdAt: now,
        updatedAt: now,
      });
      return { inquiryId, conversationId, messageId };
    });

    const conversation = await t.run((ctx) =>
      ctx.db
        .query("conversations")
        .withIndex("by_parent", (q) =>
          q.eq("parentType", "service_inquiry").eq("parentId", inquiryId),
        )
        .unique(),
    );
    expect(conversation?._id).toBe(conversationId);
    expect(await t.run((ctx) => ctx.db.get(messageId))).toMatchObject({
      conversationId,
      parentType: "service_inquiry",
      parentId: inquiryId,
    });
  });

  it("accepts inquiry parents in public chat functions and keeps them outside system messages", async () => {
    const { t, inquiryFields } = await fixture();
    const parentId = await t.run((ctx) =>
      ctx.db.insert("serviceInquiries", { ...inquiryFields, status: "open" }),
    );
    const parent = { parentType: "service_inquiry" as never, parentId };
    await expect(
      t.query(api.conversations.getConversationByParent, { ...parent, sessionToken: "unused" }),
    ).rejects.toThrow("Sign in to contribute.");
    await expect(
      t.mutation(api.conversations.getOrCreateConversationForParent, {
        ...parent,
        sessionToken: "unused",
      }),
    ).rejects.toThrow("Sign in to contribute.");
    await expect(
      t.mutation(internal.conversations.sendSystemMessage, {
        ...parent,
        eventType: "agreement_sent",
      }),
    ).rejects.toThrow(/Validator error:.*"service_inquiry"/);
  });
});
