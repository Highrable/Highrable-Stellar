import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Id } from "../../convex/_generated/dataModel";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const OWNER_WALLET = wallet("G", "A");
const AVATAR_URL = "https://images.example.test/freelancer.png";
const DESCRIPTION = "  I design practical service listings.\n\nEach line stays literal.  ";

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      walletAddress: OWNER_WALLET,
      name: "Amina Freelancer",
      avatarUrl: AVATAR_URL,
      createdAt: 1,
    });
    const fallbackOwnerId = await ctx.db.insert("users", {
      walletAddress: wallet("G", "B"),
      name: "  ",
      createdAt: 2,
    });
    const publishedId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Service with a profile",
      description: DESCRIPTION,
      category: "design",
      status: "published",
      publishedAt: 100,
      createdAt: 90,
      updatedAt: 100,
    });
    const fallbackId = await ctx.db.insert("serviceListings", {
      ownerId: fallbackOwnerId,
      title: "Service with no profile name",
      description: "A published service whose owner has no usable profile name.",
      category: "writing",
      status: "published",
      createdAt: 80,
      updatedAt: 80,
    });
    const draftId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Unpublished service",
      description: "A valid but unpublished service listing.",
      category: "other",
      status: "draft",
      createdAt: 70,
      updatedAt: 70,
    });
    const deletedId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Deleted service",
      description: "A service listing that has been deleted.",
      category: "other",
      status: "published",
      createdAt: 60,
      updatedAt: 60,
    });
    await ctx.db.delete(deletedId);

    const lifecycleId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Lifecycle service listing",
      description: "A service listing used to verify publication visibility.",
      category: "development",
      status: "draft",
      createdAt: 50,
      updatedAt: 50,
    });

    return { ownerId, publishedId, fallbackId, draftId, deletedId, lifecycleId };
  });

  return {
    t,
    ...seeded,
    sessionToken: await signSession(OWNER_WALLET),
  };
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C12 public service listing detail", () => {
  it("returns the exact published detail and preserves literal description text", async () => {
    const f = await fixture();

    await expect(
      f.t.query(api.service_listings.getPublishedListing, {
        listingId: f.publishedId,
      }),
    ).resolves.toStrictEqual({
      _id: f.publishedId,
      title: "Service with a profile",
      description: DESCRIPTION,
      category: "design",
      freelancer: {
        displayName: "Amina Freelancer",
        avatarUrl: AVATAR_URL,
      },
    });
  });

  it("uses the participant fallback and omits an absent avatar", async () => {
    const f = await fixture();

    await expect(
      f.t.query(api.service_listings.getPublishedListing, {
        listingId: f.fallbackId,
      }),
    ).resolves.toStrictEqual({
      _id: f.fallbackId,
      title: "Service with no profile name",
      description: "A published service whose owner has no usable profile name.",
      category: "writing",
      freelancer: { displayName: "Highrable participant" },
    });
  });

  it("returns null for drafts, deleted rows, malformed IDs, and IDs from another table", async () => {
    const f = await fixture();
    const listingId = api.service_listings.getPublishedListing;

    for (const id of [f.draftId, f.deletedId, "malformed", f.ownerId] as string[]) {
      await expect(f.t.query(listingId, { listingId: id })).resolves.toBeNull();
    }
  });

  it("tracks publish, unpublish, and republish on the same listing ID", async () => {
    const f = await fixture();
    const query = api.service_listings.getPublishedListing;
    const listingId: Id<"serviceListings"> = f.lifecycleId;
    const args = { listingId: listingId as string };

    await expect(f.t.query(query, args)).resolves.toBeNull();

    vi.setSystemTime(FIXED_TEST_TIME + 1_000);
    await f.t.mutation(api.service_listings.publishOwnedServiceListing, {
      sessionToken: f.sessionToken,
      listingId,
    });
    const published = await f.t.query(query, args);
    expect(published).toStrictEqual({
      _id: listingId,
      title: "Lifecycle service listing",
      description: "A service listing used to verify publication visibility.",
      category: "development",
      freelancer: {
        displayName: "Amina Freelancer",
        avatarUrl: AVATAR_URL,
      },
    });

    await f.t.mutation(api.service_listings.unpublishOwnedServiceListing, {
      sessionToken: f.sessionToken,
      listingId,
    });
    await expect(f.t.query(query, args)).resolves.toBeNull();

    vi.setSystemTime(FIXED_TEST_TIME + 2_000);
    await f.t.mutation(api.service_listings.publishOwnedServiceListing, {
      sessionToken: f.sessionToken,
      listingId,
    });
    await expect(f.t.query(query, args)).resolves.toStrictEqual(published);
  });

  it("rejects missing and non-string listing IDs through argument validation", async () => {
    const f = await fixture();
    const query = api.service_listings.getPublishedListing;

    await expect(f.t.query(query, {} as never)).rejects.toThrow();
    await expect(f.t.query(query, { listingId: 42 } as never)).rejects.toThrow();
  });
});
