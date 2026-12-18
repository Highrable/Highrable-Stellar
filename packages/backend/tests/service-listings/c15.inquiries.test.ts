import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Id } from "../../convex/_generated/dataModel";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const OWNER_WALLET = wallet("G", "A");
const SECOND_OWNER_WALLET = wallet("C", "B");
const EXTERNAL_CLIENT_WALLET = wallet("G", "C");
const PASSKEY_CLIENT_WALLET = wallet("C", "D");
const INCOMPLETE_CLIENT_WALLET = wallet("G", "E");

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      walletAddress: OWNER_WALLET,
      walletType: "external_wallet",
      onboardingCompletedAt: 6,
      createdAt: 1,
    });
    const secondOwnerId = await ctx.db.insert("users", {
      walletAddress: SECOND_OWNER_WALLET,
      walletType: "passkey_smart_account",
      createdAt: 2,
    });
    const externalClientId = await ctx.db.insert("users", {
      walletAddress: EXTERNAL_CLIENT_WALLET,
      walletType: "external_wallet",
      onboardingCompletedAt: 10,
      createdAt: 3,
    });
    const passkeyClientId = await ctx.db.insert("users", {
      walletAddress: PASSKEY_CLIENT_WALLET,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 20,
      createdAt: 4,
    });
    await ctx.db.insert("users", {
      walletAddress: INCOMPLETE_CLIENT_WALLET,
      walletType: "external_wallet",
      createdAt: 5,
    });

    const listingFields = {
      title: "A useful freelance service",
      description: "A published service description with enough detail.",
      category: "development" as const,
      status: "published" as const,
      publishedAt: 100,
      createdAt: 90,
      updatedAt: 100,
    };
    const listingId = await ctx.db.insert("serviceListings", { ...listingFields, ownerId });
    const secondListingId = await ctx.db.insert("serviceListings", {
      ...listingFields,
      ownerId: secondOwnerId,
    });
    const draftListingId = await ctx.db.insert("serviceListings", {
      ...listingFields,
      ownerId,
      status: "draft",
      publishedAt: undefined,
    });
    const missingListingId = await ctx.db.insert("serviceListings", {
      ...listingFields,
      ownerId,
    });
    await ctx.db.delete(missingListingId);

    return {
      ownerId,
      secondOwnerId,
      externalClientId,
      passkeyClientId,
      listingId,
      secondListingId,
      draftListingId,
      missingListingId,
    };
  });

  return {
    t,
    ...seeded,
    ownerToken: await signSession(OWNER_WALLET),
    externalClientToken: await signSession(EXTERNAL_CLIENT_WALLET),
    passkeyClientToken: await signSession(PASSKEY_CLIENT_WALLET),
    incompleteClientToken: await signSession(INCOMPLETE_CLIENT_WALLET),
  };
}

async function inquirySnapshot(t: Awaited<ReturnType<typeof fixture>>["t"]) {
  return await t.run((ctx) => ctx.db.query("serviceInquiries").collect());
}

async function expectRequestError(
  request: Promise<unknown>,
  code: "FORBIDDEN" | "BAD_REQUEST" | "NOT_FOUND",
  message: string,
) {
  await expect(request).rejects.toMatchObject({ data: { code, message } });
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C15 persisted service inquiries", () => {
  it.each([
    {
      client: "an external-wallet client",
      tokenKey: "externalClientToken",
      clientKey: "externalClientId",
    },
    {
      client: "a passkey client",
      tokenKey: "passkeyClientToken",
      clientKey: "passkeyClientId",
    },
  ] as const)("stores the participant IDs for $client", async ({ tokenKey, clientKey }) => {
    const f = await fixture();
    const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f[tokenKey],
      listingId: f.listingId,
    });

    const inquiry = await f.t.run((ctx) => ctx.db.get(inquiryId));
    expect(inquiry).toMatchObject({
      _id: inquiryId,
      listingId: f.listingId,
      clientId: f[clientKey],
      freelancerId: f.ownerId,
      status: "open",
    });
    expect(inquiry?._creationTime).toEqual(expect.any(Number));
    expect(inquiry).not.toHaveProperty("createdAt");
    expect(await inquirySnapshot(f.t)).toHaveLength(1);
  });

  it("returns the existing inquiry ID for repeat and concurrent requests", async () => {
    const f = await fixture();
    const args = { sessionToken: f.externalClientToken, listingId: f.listingId };
    const firstId = await f.t.mutation(api.service_listings.requestServiceListing, args);

    await expect(f.t.mutation(api.service_listings.requestServiceListing, args)).resolves.toBe(
      firstId,
    );
    const concurrentIds = await Promise.all([
      f.t.mutation(api.service_listings.requestServiceListing, args),
      f.t.mutation(api.service_listings.requestServiceListing, args),
    ]);

    expect(concurrentIds).toEqual([firstId, firstId]);
    expect(await inquirySnapshot(f.t)).toHaveLength(1);
  });

  it("creates separate inquiries for different clients or listings", async () => {
    const f = await fixture();
    const ids = await Promise.all([
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.externalClientToken,
        listingId: f.listingId,
      }),
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.passkeyClientToken,
        listingId: f.listingId,
      }),
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.externalClientToken,
        listingId: f.secondListingId,
      }),
    ]);

    expect(new Set(ids).size).toBe(3);
    expect(await inquirySnapshot(f.t)).toHaveLength(3);
  });

  it("rejects unusable sessions without creating inquiries", async () => {
    const f = await fixture();
    const invalidSessions = [
      undefined,
      " ",
      "malformed-token",
      await signSession(EXTERNAL_CLIENT_WALLET, Date.now() - 1),
      await signSession(
        EXTERNAL_CLIENT_WALLET,
        Date.now() + 1_000,
        "another-test-secret-long-enough",
      ),
      await signSession(wallet("G", "Z")),
    ];

    for (const sessionToken of invalidSessions) {
      const before = await inquirySnapshot(f.t);
      await expectRequestError(
        f.t.mutation(api.service_listings.requestServiceListing, {
          ...(sessionToken === undefined ? {} : { sessionToken }),
          listingId: f.listingId,
        }),
        "FORBIDDEN",
        "A valid Highrable session is required.",
      );
      expect(await inquirySnapshot(f.t)).toStrictEqual(before);
    }
  });

  it("requires onboarding and forbids self-requests without creating inquiries", async () => {
    const f = await fixture();
    await expectRequestError(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.incompleteClientToken,
        listingId: f.listingId,
      }),
      "BAD_REQUEST",
      "Complete onboarding before using this action.",
    );
    await expectRequestError(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.ownerToken,
        listingId: f.listingId,
      }),
      "FORBIDDEN",
      "You cannot request your own service listing.",
    );
    expect(await inquirySnapshot(f.t)).toEqual([]);
  });

  it("uses one NOT_FOUND result for missing, draft, and unpublished listings", async () => {
    const f = await fixture();
    const unpublishedId = await f.t.run(async (ctx) => {
      const id = await ctx.db.insert("serviceListings", {
        ownerId: f.ownerId,
        title: "Previously published service",
        description: "This service is currently unpublished and unavailable.",
        category: "design",
        status: "published",
        publishedAt: 110,
        createdAt: 100,
        updatedAt: 110,
      });
      await ctx.db.patch(id, { status: "draft", publishedAt: undefined });
      return id;
    });
    const unavailableIds = [f.missingListingId, f.draftListingId, unpublishedId];

    for (const listingId of unavailableIds) {
      const before = await inquirySnapshot(f.t);
      await expectRequestError(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.externalClientToken,
          listingId,
        }),
        "NOT_FOUND",
        "Service listing not found.",
      );
      expect(await inquirySnapshot(f.t)).toStrictEqual(before);
    }
  });

  it("rejects malformed and wrong-table IDs without creating inquiries", async () => {
    const f = await fixture();
    const invalidIds = ["malformed", f.ownerId] as unknown as Id<"serviceListings">[];

    for (const listingId of invalidIds) {
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.externalClientToken,
          listingId,
        }),
      ).rejects.toThrow();
      expect(await inquirySnapshot(f.t)).toEqual([]);
    }
  });

  it("keeps the inquiry through unpublish and reuses it after republish", async () => {
    const f = await fixture();
    const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.externalClientToken,
      listingId: f.listingId,
    });
    const ownerArgs = { sessionToken: f.ownerToken, listingId: f.listingId };

    await f.t.mutation(api.service_listings.unpublishOwnedServiceListing, ownerArgs);
    await expectRequestError(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.externalClientToken,
        listingId: f.listingId,
      }),
      "NOT_FOUND",
      "Service listing not found.",
    );
    expect(await inquirySnapshot(f.t)).toMatchObject([
      { _id: inquiryId, listingId: f.listingId, status: "open" },
    ]);

    await f.t.mutation(api.service_listings.publishOwnedServiceListing, ownerArgs);
    await expect(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.externalClientToken,
        listingId: f.listingId,
      }),
    ).resolves.toBe(inquiryId);
    expect(await inquirySnapshot(f.t)).toHaveLength(1);
  });
});
