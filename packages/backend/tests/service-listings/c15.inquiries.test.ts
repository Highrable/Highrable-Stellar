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

describe("service inquiry persistence", () => {
  it.each([
    {
      client: "external-wallet",
      tokenKey: "externalClientToken",
      walletAddress: EXTERNAL_CLIENT_WALLET,
    },
    { client: "passkey", tokenKey: "passkeyClientToken", walletAddress: PASSKEY_CLIENT_WALLET },
  ] as const)(
    "provisions one inbox thread for both participants with a $client request",
    async ({ tokenKey, walletAddress }) => {
      const f = await fixture();
      const request = {
        sessionToken: f[tokenKey],
        listingId: f.listingId,
      };
      const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, request);
      const clientInbox = await f.t.query(api.conversations.getConversationsForCurrentWallet, {
        sessionToken: f[tokenKey],
      });
      const freelancerInbox = await f.t.query(api.conversations.getConversationsForCurrentWallet, {
        sessionToken: f.ownerToken,
      });
      const clientThread = clientInbox.find((conversation) => conversation.parentId === inquiryId);

      expect(clientThread).toMatchObject({ parentType: "service_inquiry", parentId: inquiryId });
      expect(freelancerInbox).toContainEqual(expect.objectContaining({ _id: clientThread?._id }));
      expect(clientThread?.lastMessageId).toBeUndefined();
      const memberships = await f.t.run((ctx) =>
        ctx.db
          .query("conversationParticipants")
          .withIndex("by_conversation_wallet", (q) => q.eq("conversationId", clientThread!._id))
          .collect(),
      );
      expect(memberships.map(({ walletAddress, status }) => ({ walletAddress, status }))).toEqual(
        [
          { walletAddress: OWNER_WALLET, status: "active" },
          { walletAddress, status: "active" },
        ].sort((left, right) => left.walletAddress.localeCompare(right.walletAddress)),
      );

      const beforeReplay = await f.t.run(async (ctx) => ({
        inquiries: await ctx.db.query("serviceInquiries").collect(),
        conversations: await ctx.db.query("conversations").collect(),
        participants: await ctx.db.query("conversationParticipants").collect(),
      }));
      await expect(f.t.mutation(api.service_listings.requestServiceListing, request)).resolves.toBe(
        inquiryId,
      );
      expect(
        await f.t.run(async (ctx) => ({
          inquiries: await ctx.db.query("serviceInquiries").collect(),
          conversations: await ctx.db.query("conversations").collect(),
          participants: await ctx.db.query("conversationParticipants").collect(),
        })),
      ).toStrictEqual(beforeReplay);

      const unrelatedInbox = await f.t.query(api.conversations.getConversationsForCurrentWallet, {
        sessionToken: await signSession(SECOND_OWNER_WALLET),
      });
      expect(unrelatedInbox).not.toContainEqual(
        expect.objectContaining({ _id: clientThread?._id }),
      );
    },
  );

  it("rolls back inquiry creation when a valid thread cannot be provisioned", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.delete(f.ownerId));
    const before = await f.t.run(async (ctx) => ({
      inquiries: await ctx.db.query("serviceInquiries").collect(),
      conversations: await ctx.db.query("conversations").collect(),
      participants: await ctx.db.query("conversationParticipants").collect(),
    }));

    await expect(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.externalClientToken,
        listingId: f.listingId,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND", message: "Conversation not found." } });
    expect(
      await f.t.run(async (ctx) => ({
        inquiries: await ctx.db.query("serviceInquiries").collect(),
        conversations: await ctx.db.query("conversations").collect(),
        participants: await ctx.db.query("conversationParticipants").collect(),
      })),
    ).toStrictEqual(before);
  });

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

  it.each([
    { client: "external-wallet", tokenKey: "externalClientToken", clientKey: "externalClientId" },
    { client: "passkey", tokenKey: "passkeyClientToken", clientKey: "passkeyClientId" },
  ] as const)(
    "creates one inquiry for concurrent $client requests before the first write",
    async ({ tokenKey, clientKey }) => {
      const f = await fixture();
      const args = { sessionToken: f[tokenKey], listingId: f.listingId };
      const concurrentIds = await Promise.all([
        f.t.mutation(api.service_listings.requestServiceListing, args),
        f.t.mutation(api.service_listings.requestServiceListing, args),
        f.t.mutation(api.service_listings.requestServiceListing, args),
      ]);

      expect(new Set(concurrentIds).size).toBe(1);
      const [inquiryId] = concurrentIds;
      const beforeRetry = await inquirySnapshot(f.t);
      expect(beforeRetry).toHaveLength(1);
      expect(beforeRetry[0]).toMatchObject({
        _id: inquiryId,
        listingId: f.listingId,
        clientId: f[clientKey],
        freelancerId: f.ownerId,
        status: "open",
      });

      vi.setSystemTime(Date.now() + 60_000);
      await expect(f.t.mutation(api.service_listings.requestServiceListing, args)).resolves.toBe(
        inquiryId,
      );
      expect(await inquirySnapshot(f.t)).toStrictEqual(beforeRetry);
    },
  );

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
    const inquiries = await inquirySnapshot(f.t);
    expect(inquiries).toHaveLength(3);
    expect(inquiries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          _id: ids[0],
          listingId: f.listingId,
          clientId: f.externalClientId,
          freelancerId: f.ownerId,
          status: "open",
        }),
        expect.objectContaining({
          _id: ids[1],
          listingId: f.listingId,
          clientId: f.passkeyClientId,
          freelancerId: f.ownerId,
          status: "open",
        }),
        expect.objectContaining({
          _id: ids[2],
          listingId: f.secondListingId,
          clientId: f.externalClientId,
          freelancerId: f.secondOwnerId,
          status: "open",
        }),
      ]),
    );
  });

  it("rejects unusable sessions without changing existing inquiries", async () => {
    const f = await fixture();
    await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.externalClientToken,
      listingId: f.listingId,
    });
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

  it("requires onboarding and forbids self-requests without changing existing inquiries", async () => {
    const f = await fixture();
    await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.passkeyClientToken,
      listingId: f.secondListingId,
    });
    const before = await inquirySnapshot(f.t);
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
    expect(await inquirySnapshot(f.t)).toStrictEqual(before);
  });

  it("uses one NOT_FOUND result for missing, draft, and unpublished listings without changing inquiries", async () => {
    const f = await fixture();
    await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.externalClientToken,
      listingId: f.listingId,
    });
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

  it("rejects malformed and wrong-table IDs without changing existing inquiries", async () => {
    const f = await fixture();
    await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.externalClientToken,
      listingId: f.listingId,
    });
    const invalidIds = ["malformed", f.ownerId] as unknown as Id<"serviceListings">[];

    for (const listingId of invalidIds) {
      const before = await inquirySnapshot(f.t);
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.externalClientToken,
          listingId,
        }),
      ).rejects.toThrow();
      expect(await inquirySnapshot(f.t)).toStrictEqual(before);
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
