import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const OWNER_WALLET = wallet("G", "A");
const SECOND_OWNER_WALLET = wallet("C", "B");
const EXTERNAL_CLIENT_WALLET = wallet("G", "C");
const PASSKEY_CLIENT_WALLET = wallet("C", "D");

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
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "A useful freelance service",
      description: "A published service description with enough detail.",
      category: "development",
      status: "published",
      publishedAt: 100,
      createdAt: 90,
      updatedAt: 100,
    });
    return { ownerId, secondOwnerId, externalClientId, passkeyClientId, listingId };
  });

  return {
    t,
    ...seeded,
    ownerToken: await signSession(OWNER_WALLET),
    unrelatedToken: await signSession(SECOND_OWNER_WALLET),
    externalClientToken: await signSession(EXTERNAL_CLIENT_WALLET),
    passkeyClientToken: await signSession(PASSKEY_CLIENT_WALLET),
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function snapshot(f: Fixture) {
  return await f.t.run(async (ctx) => ({
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
  }));
}

async function seedLegacyInquiry(f: Fixture, clientId: Fixture["externalClientId"]) {
  return await f.t.run((ctx) =>
    ctx.db.insert("serviceInquiries", {
      listingId: f.listingId,
      clientId,
      freelancerId: f.ownerId,
      status: "open",
    }),
  );
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C10 service inquiry persistence and provisioning", () => {
  it.each([
    {
      client: "external-wallet",
      tokenKey: "externalClientToken",
      clientIdKey: "externalClientId",
      clientWallet: EXTERNAL_CLIENT_WALLET,
      clientType: "external_wallet",
    },
    {
      client: "passkey",
      tokenKey: "passkeyClientToken",
      clientIdKey: "passkeyClientId",
      clientWallet: PASSKEY_CLIENT_WALLET,
      clientType: "passkey_smart_account",
    },
  ] as const)(
    "concurrent $client requests keep one inquiry, thread, and participant pair",
    async ({ tokenKey, clientIdKey, clientWallet, clientType }) => {
      const f = await fixture();
      const args = { sessionToken: f[tokenKey], listingId: f.listingId };
      const inquiryIds = await Promise.all([
        f.t.mutation(api.service_listings.requestServiceListing, args),
        f.t.mutation(api.service_listings.requestServiceListing, args),
        f.t.mutation(api.service_listings.requestServiceListing, args),
      ]);

      expect(new Set(inquiryIds).size).toBe(1);
      const [inquiryId] = inquiryIds;
      const persisted = await snapshot(f);
      expect(persisted.inquiries).toEqual([
        expect.objectContaining({
          _id: inquiryId,
          listingId: f.listingId,
          clientId: f[clientIdKey],
          freelancerId: f.ownerId,
          status: "open",
        }),
      ]);
      expect(persisted.conversations).toEqual([
        expect.objectContaining({ parentType: "service_inquiry", parentId: inquiryId }),
      ]);
      const conversation = persisted.conversations[0];
      expect(conversation.participantWallets).toEqual([clientWallet, OWNER_WALLET].sort());
      expect(persisted.participants).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            conversationId: conversation._id,
            walletAddress: clientWallet,
            walletType: clientType,
            status: "active",
          }),
          expect.objectContaining({
            conversationId: conversation._id,
            walletAddress: OWNER_WALLET,
            walletType: "external_wallet",
            status: "active",
          }),
        ]),
      );
      expect(persisted.participants).toHaveLength(2);

      for (const sessionToken of [f[tokenKey], f.ownerToken]) {
        const inbox = await f.t.query(api.conversations.getConversationsForCurrentWallet, {
          sessionToken,
        });
        expect(inbox).toContainEqual(expect.objectContaining({ _id: conversation._id }));
      }

      vi.setSystemTime(Date.now() + 60_000);
      await expect(f.t.mutation(api.service_listings.requestServiceListing, args)).resolves.toBe(
        inquiryId,
      );
      expect(await snapshot(f)).toStrictEqual(persisted);
    },
  );

  it("converges competing request and participant opens on a legacy inquiry", async () => {
    const f = await fixture();
    const inquiryId = await seedLegacyInquiry(f, f.externalClientId);
    const [requestedId, clientConversationId, freelancerConversationId] = await Promise.all([
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.externalClientToken,
        listingId: f.listingId,
      }),
      f.t.mutation(api.conversations.getOrCreateConversationForParent, {
        parentType: "service_inquiry",
        parentId: inquiryId,
        sessionToken: f.externalClientToken,
      }),
      f.t.mutation(api.conversations.getOrCreateConversationForParent, {
        parentType: "service_inquiry",
        parentId: inquiryId,
        sessionToken: f.ownerToken,
      }),
    ]);

    expect(requestedId).toBe(inquiryId);
    expect(clientConversationId).toBe(freelancerConversationId);
    const persisted = await snapshot(f);
    expect(persisted.inquiries).toHaveLength(1);
    expect(persisted.inquiries[0]._id).toBe(inquiryId);
    expect(persisted.conversations).toEqual([
      expect.objectContaining({
        _id: clientConversationId,
        parentType: "service_inquiry",
        parentId: inquiryId,
        participantWallets: [OWNER_WALLET, EXTERNAL_CLIENT_WALLET].sort(),
      }),
    ]);
    expect(persisted.participants).toHaveLength(2);

    await expect(
      f.t.mutation(api.conversations.getOrCreateConversationForParent, {
        parentType: "service_inquiry",
        parentId: inquiryId,
        sessionToken: f.ownerToken,
      }),
    ).resolves.toBe(clientConversationId);
    expect(await snapshot(f)).toStrictEqual(persisted);
  });

  it("rolls back inquiry and thread rows when a membership write exceeds the transaction limit", async () => {
    const t = convexTest({ schema, modules, transactionLimits: { documentsWritten: 3 } });
    const seeded = await t.run(async (ctx) => {
      const ownerId = await ctx.db.insert("users", {
        walletAddress: OWNER_WALLET,
        walletType: "external_wallet",
        createdAt: 1,
      });
      await ctx.db.insert("users", {
        walletAddress: EXTERNAL_CLIENT_WALLET,
        walletType: "external_wallet",
        onboardingCompletedAt: 2,
        createdAt: 2,
      });
      const listingId = await ctx.db.insert("serviceListings", {
        ownerId,
        title: "A useful freelance service",
        description: "A published service description with enough detail.",
        category: "development",
        status: "published",
        publishedAt: 100,
        createdAt: 90,
        updatedAt: 100,
      });
      return { listingId };
    });
    const sessionToken = await signSession(EXTERNAL_CLIENT_WALLET);
    const before = await t.run(async (ctx) => ({
      inquiries: await ctx.db.query("serviceInquiries").collect(),
      conversations: await ctx.db.query("conversations").collect(),
      participants: await ctx.db.query("conversationParticipants").collect(),
    }));

    await expect(
      t.mutation(api.service_listings.requestServiceListing, {
        sessionToken,
        listingId: seeded.listingId,
      }),
    ).rejects.toThrow("Wrote too many documents in a single function execution");
    await expect(
      t.run(async (ctx) => ({
        inquiries: await ctx.db.query("serviceInquiries").collect(),
        conversations: await ctx.db.query("conversations").collect(),
        participants: await ctx.db.query("conversationParticipants").collect(),
      })),
    ).resolves.toStrictEqual(before);
  });

  it.each(["request-created", "legacy"] as const)(
    "preserves inquiry identity and participant access through unpublish/republish for a $case thread",
    async (caseType) => {
      const f = await fixture();
      const inquiryId =
        caseType === "legacy"
          ? await seedLegacyInquiry(f, f.externalClientId)
          : await f.t.mutation(api.service_listings.requestServiceListing, {
              sessionToken: f.externalClientToken,
              listingId: f.listingId,
            });
      if (caseType === "request-created") {
        await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.externalClientToken,
        });
      }

      await f.t.mutation(api.service_listings.unpublishOwnedServiceListing, {
        sessionToken: f.ownerToken,
        listingId: f.listingId,
      });
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.externalClientToken,
          listingId: f.listingId,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId,
          sessionToken: f.externalClientToken,
        }),
      ).resolves.toMatchObject({ role: "client", status: "open" });
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId,
          sessionToken: f.ownerToken,
        }),
      ).resolves.toMatchObject({ role: "freelancer", status: "open" });
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId,
          sessionToken: f.unrelatedToken,
        }),
      ).resolves.toBeNull();

      const [clientConversationId, freelancerConversationId] = await Promise.all([
        f.t.mutation(api.conversations.getOrCreateConversationForParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.externalClientToken,
        }),
        f.t.mutation(api.conversations.getOrCreateConversationForParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.ownerToken,
        }),
      ]);
      expect(clientConversationId).toBe(freelancerConversationId);
      const beforeRepublish = await snapshot(f);
      expect(beforeRepublish.inquiries.map((inquiry) => inquiry._id)).toEqual([inquiryId]);
      expect(beforeRepublish.conversations).toEqual([
        expect.objectContaining({ _id: clientConversationId, parentId: inquiryId }),
      ]);
      expect(beforeRepublish.participants).toHaveLength(2);

      await expect(
        f.t.query(api.conversations.getConversationByParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.unrelatedToken,
        }),
      ).resolves.toBeNull();
      const unrelatedInbox = await f.t.query(api.conversations.getConversationsForCurrentWallet, {
        sessionToken: f.unrelatedToken,
      });
      expect(unrelatedInbox).not.toContainEqual(
        expect.objectContaining({ _id: clientConversationId }),
      );

      await f.t.mutation(api.service_listings.publishOwnedServiceListing, {
        sessionToken: f.ownerToken,
        listingId: f.listingId,
      });
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.externalClientToken,
          listingId: f.listingId,
        }),
      ).resolves.toBe(inquiryId);
      await expect(
        f.t.mutation(api.conversations.getOrCreateConversationForParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.ownerToken,
        }),
      ).resolves.toBe(clientConversationId);
      expect(await snapshot(f)).toStrictEqual(beforeRepublish);
    },
  );
});
