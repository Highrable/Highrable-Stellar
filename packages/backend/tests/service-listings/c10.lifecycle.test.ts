import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Doc, Id } from "../../convex/_generated/dataModel";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const VALID_LISTING = {
  title: "Reliable Stellar contract review",
  description: "I review Stellar contracts for clarity, safety, and correctness.",
  category: "development" as const,
};

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

async function createFixture() {
  const t = convexTest(schema, modules);
  const users = await t.run(async (ctx) => {
    const externalWallet = wallet("G", "A");
    const passkeyWallet = wallet("C", "B");
    const unrelatedWallet = wallet("G", "C");
    const externalOwnerId = await ctx.db.insert("users", {
      walletAddress: externalWallet,
      walletType: "external_wallet",
      onboardingCompletedAt: 1,
      createdAt: 1,
    });
    const passkeyOwnerId = await ctx.db.insert("users", {
      walletAddress: passkeyWallet,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 2,
      createdAt: 2,
    });
    const unrelatedOwnerId = await ctx.db.insert("users", {
      walletAddress: unrelatedWallet,
      onboardingCompletedAt: 3,
      createdAt: 3,
    });
    return {
      externalWallet,
      passkeyWallet,
      unrelatedWallet,
      externalOwnerId,
      passkeyOwnerId,
      unrelatedOwnerId,
    };
  });

  return {
    t,
    ...users,
    externalToken: await signSession(users.externalWallet),
    passkeyToken: await signSession(users.passkeyWallet),
    unrelatedToken: await signSession(users.unrelatedWallet),
  };
}

type Fixture = Awaited<ReturnType<typeof createFixture>>;

async function listingSnapshot(f: Fixture) {
  return await f.t.run((ctx) => ctx.db.query("serviceListings").collect());
}

async function expectOwnedReadback(
  f: Fixture,
  sessionToken: string,
  listingId: Id<"serviceListings">,
  expected: Partial<Doc<"serviceListings">>,
) {
  const listing = await f.t.action(api.service_listings.getOwnedListingForEdit, {
    sessionToken,
    listingId,
  });
  expect(listing).toMatchObject({ _id: listingId, ...expected });
  return listing!;
}

describe("C10 connected service-listing lifecycle", () => {
  it.each([
    { owner: "external wallet", token: "externalToken", ownerId: "externalOwnerId" },
    { owner: "passkey", token: "passkeyToken", ownerId: "passkeyOwnerId" },
  ] as const)("creates, edits, publishes, and unpublishes for a $owner", async (owner) => {
    const f = await createFixture();
    const sessionToken = f[owner.token];
    const ownerId = f[owner.ownerId];

    const listingId = await f.t.mutation(api.service_listings.createServiceListingDraft, {
      sessionToken,
      ...VALID_LISTING,
    });
    const created = await expectOwnedReadback(f, sessionToken, listingId, {
      ownerId,
      ...VALID_LISTING,
      status: "draft",
    });
    expect(created.publishedAt).toBeUndefined();
    expect(created.createdAt).toBe(created.updatedAt);

    vi.setSystemTime(FIXED_TEST_TIME + 1_000);
    await expect(
      f.t.mutation(api.service_listings.updateOwnedServiceListing, {
        sessionToken,
        listingId,
        title: "A revised Stellar service",
        description: "The updated draft description is long enough to publish safely.",
        category: "design",
      }),
    ).resolves.toBe(listingId);
    const editedDraft = await expectOwnedReadback(f, sessionToken, listingId, {
      ownerId,
      createdAt: created.createdAt,
      title: "A revised Stellar service",
      description: "The updated draft description is long enough to publish safely.",
      category: "design",
      status: "draft",
      updatedAt: FIXED_TEST_TIME + 1_000,
    });
    expect(editedDraft.publishedAt).toBeUndefined();

    vi.setSystemTime(FIXED_TEST_TIME + 2_000);
    await expect(
      f.t.mutation(api.service_listings.publishOwnedServiceListing, { sessionToken, listingId }),
    ).resolves.toEqual({ listingId, status: "published" });
    const published = await expectOwnedReadback(f, sessionToken, listingId, {
      ownerId,
      createdAt: created.createdAt,
      status: "published",
      publishedAt: FIXED_TEST_TIME + 2_000,
      updatedAt: FIXED_TEST_TIME + 2_000,
    });

    vi.setSystemTime(FIXED_TEST_TIME + 3_000);
    await expect(
      f.t.mutation(api.service_listings.updateOwnedServiceListing, {
        sessionToken,
        listingId,
        title: "An edited published service",
        description: "The published listing remains available after its owner edits the content.",
        category: "marketing",
      }),
    ).resolves.toBe(listingId);
    const editedPublished = await expectOwnedReadback(f, sessionToken, listingId, {
      ownerId,
      createdAt: created.createdAt,
      status: "published",
      publishedAt: published.publishedAt,
      updatedAt: FIXED_TEST_TIME + 3_000,
      title: "An edited published service",
      category: "marketing",
    });
    expect(editedPublished.description).toBe(
      "The published listing remains available after its owner edits the content.",
    );

    vi.setSystemTime(FIXED_TEST_TIME + 4_000);
    await expect(
      f.t.mutation(api.service_listings.unpublishOwnedServiceListing, { sessionToken, listingId }),
    ).resolves.toEqual({ listingId, status: "draft" });
    const unpublished = await expectOwnedReadback(f, sessionToken, listingId, {
      ownerId,
      createdAt: created.createdAt,
      title: editedPublished.title,
      description: editedPublished.description,
      category: editedPublished.category,
      status: "draft",
      updatedAt: FIXED_TEST_TIME + 4_000,
    });
    expect(unpublished.publishedAt).toBeUndefined();

    vi.setSystemTime(FIXED_TEST_TIME + 5_000);
    await expect(
      f.t.mutation(api.service_listings.publishOwnedServiceListing, { sessionToken, listingId }),
    ).resolves.toEqual({ listingId, status: "published" });
    await expectOwnedReadback(f, sessionToken, listingId, {
      ownerId,
      createdAt: created.createdAt,
      title: editedPublished.title,
      description: editedPublished.description,
      category: editedPublished.category,
      status: "published",
      publishedAt: FIXED_TEST_TIME + 5_000,
      updatedAt: FIXED_TEST_TIME + 5_000,
    });
  });

  it.each([
    { state: "draft", status: "draft", publishedAt: undefined },
    { state: "published", status: "published", publishedAt: FIXED_TEST_TIME + 1_000 },
  ] as const)(
    "preserves a $state listing after invalid owner edits",
    async ({ status, publishedAt }) => {
      const f = await createFixture();
      const listingId = await f.t.mutation(api.service_listings.createServiceListingDraft, {
        sessionToken: f.externalToken,
        ...VALID_LISTING,
      });
      if (status === "published") {
        vi.setSystemTime(FIXED_TEST_TIME + 1_000);
        await f.t.mutation(api.service_listings.publishOwnedServiceListing, {
          sessionToken: f.externalToken,
          listingId,
        });
      }

      const invalidEdits = [
        { ...VALID_LISTING, title: "tiny" },
        { ...VALID_LISTING, description: "too short" },
      ];
      for (const invalidEdit of invalidEdits) {
        const before = await listingSnapshot(f);
        await expect(
          f.t.mutation(api.service_listings.updateOwnedServiceListing, {
            sessionToken: f.externalToken,
            listingId,
            ...invalidEdit,
          }),
        ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
        expect(await listingSnapshot(f)).toStrictEqual(before);
      }
      const stored = await f.t.run((ctx) => ctx.db.get(listingId));
      expect(stored?.status).toBe(status);
      expect(stored?.publishedAt).toBe(publishedAt);
    },
  );

  it.each([
    { operation: "edit", status: "draft" },
    { operation: "edit", status: "published" },
    { operation: "publish", status: "draft" },
    { operation: "publish", status: "published" },
    { operation: "unpublish", status: "draft" },
    { operation: "unpublish", status: "published" },
  ] as const)(
    "rejects unrelated-owner $operation on a $status listing without writes",
    async ({ operation, status }) => {
      const f = await createFixture();
      const listingId = await f.t.mutation(api.service_listings.createServiceListingDraft, {
        sessionToken: f.externalToken,
        ...VALID_LISTING,
      });
      if (status === "published") {
        await f.t.mutation(api.service_listings.publishOwnedServiceListing, {
          sessionToken: f.externalToken,
          listingId,
        });
      }
      const unrelatedListingId = await f.t.mutation(
        api.service_listings.createServiceListingDraft,
        { sessionToken: f.unrelatedToken, ...VALID_LISTING },
      );
      const before = await listingSnapshot(f);
      const args = { sessionToken: f.unrelatedToken, listingId };
      const request =
        operation === "edit"
          ? f.t.mutation(api.service_listings.updateOwnedServiceListing, {
              ...args,
              ...VALID_LISTING,
            })
          : operation === "publish"
            ? f.t.mutation(api.service_listings.publishOwnedServiceListing, args)
            : f.t.mutation(api.service_listings.unpublishOwnedServiceListing, args);

      await expect(request).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      expect(await listingSnapshot(f)).toStrictEqual(before);
      await expectOwnedReadback(f, f.unrelatedToken, unrelatedListingId, {
        ownerId: f.unrelatedOwnerId,
        status: "draft",
      });
    },
  );
});
