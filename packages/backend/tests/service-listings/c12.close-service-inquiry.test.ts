import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const CLIENT_WALLET = wallet("G", "A");
const FREELANCER_WALLET = wallet("C", "B");
const UNRELATED_WALLET = wallet("G", "C");

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const clientId = await ctx.db.insert("users", {
      walletAddress: CLIENT_WALLET,
      walletType: "external_wallet",
      onboardingCompletedAt: 10,
      createdAt: 1,
    });
    const freelancerId = await ctx.db.insert("users", {
      walletAddress: FREELANCER_WALLET,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 20,
      createdAt: 2,
    });
    await ctx.db.insert("users", {
      walletAddress: UNRELATED_WALLET,
      walletType: "external_wallet",
      createdAt: 3,
    });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "A useful freelance service",
      description: "A published service description with enough detail.",
      category: "development",
      status: "published",
      publishedAt: 100,
      createdAt: 90,
      updatedAt: 100,
    });
    const inquiryId = await ctx.db.insert("serviceInquiries", {
      listingId,
      clientId,
      freelancerId,
      status: "open",
    });
    return { clientId, freelancerId, listingId, inquiryId };
  });

  return {
    t,
    ...seeded,
    clientToken: await signSession(CLIENT_WALLET),
    freelancerToken: await signSession(FREELANCER_WALLET),
    unrelatedToken: await signSession(UNRELATED_WALLET),
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function snapshot(f: Fixture) {
  return await f.t.run(async (ctx) => ({
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
    escrows: await ctx.db.query("escrows").collect(),
    transactions: await ctx.db.query("transactions").collect(),
  }));
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C12 closing a private service inquiry", () => {
  it.each([
    { role: "client", sessionKey: "clientToken" },
    { role: "freelancer", sessionKey: "freelancerToken" },
  ] as const)(
    "allows the stored $role to close and retain readable history",
    async ({ sessionKey }) => {
      const f = await fixture();
      const conversationId = await f.t.mutation(
        api.conversations.getOrCreateConversationForParent,
        {
          parentType: "service_inquiry",
          parentId: f.inquiryId,
          sessionToken: f.clientToken,
        },
      );
      const clientMessageId = await f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "Client message retained after closure.",
        attachmentIds: [],
      });
      await f.t.mutation(api.conversations.markConversationRead, {
        conversationId,
        sessionToken: f.clientToken,
        lastReadMessageId: clientMessageId,
      });
      const freelancerMessageId = await f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.freelancerToken,
        body: "Freelancer message retained after closure.",
        attachmentIds: [],
      });
      const beforeClose = await snapshot(f);

      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId: f.inquiryId,
          sessionToken: f[sessionKey],
        }),
      ).resolves.toEqual({ inquiryId: f.inquiryId, status: "closed" });
      const immediatelyClosed = await snapshot(f);
      expect(immediatelyClosed.inquiries).toEqual([
        expect.objectContaining({ _id: f.inquiryId, status: "closed" }),
      ]);
      expect(immediatelyClosed.conversations).toEqual([
        expect.objectContaining({
          _id: conversationId,
          status: "locked",
          lastMessageId: freelancerMessageId,
          lastMessagePreview: "Freelancer message retained after closure.",
        }),
      ]);
      expect(immediatelyClosed.messages).toStrictEqual(beforeClose.messages);
      expect(immediatelyClosed.participants).toStrictEqual(beforeClose.participants);
      expect(immediatelyClosed.reads).toStrictEqual(beforeClose.reads);

      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        const history = await f.t.query(api.conversations.getMessagesForConversation, {
          conversationId,
          sessionToken,
        });
        expect(history.map((message) => message._id)).toEqual([
          clientMessageId,
          freelancerMessageId,
        ]);
        await expect(
          f.t.mutation(api.conversations.markConversationRead, {
            conversationId,
            sessionToken,
            lastReadMessageId: freelancerMessageId,
          }),
        ).resolves.toBeTruthy();
        await expect(
          f.t.query(api.conversations.getConversationsForCurrentWallet, { sessionToken }),
        ).resolves.toContainEqual(
          expect.objectContaining({ _id: conversationId, status: "locked" }),
        );
      }

      for (const [sessionToken, body] of [
        [f.clientToken, "Client cannot send after close."],
        [f.freelancerToken, "Freelancer cannot send after close."],
      ] as const) {
        await expect(
          f.t.mutation(api.conversations.sendMessage, {
            conversationId,
            sessionToken,
            body,
            attachmentIds: [],
          }),
        ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
      }
      await expect(
        f.t.mutation(api.conversations.softDeleteMessage, {
          messageId: clientMessageId,
          sessionToken: f.clientToken,
        }),
      ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
      await expect(
        f.t.mutation(api.conversations.softDeleteMessage, {
          messageId: freelancerMessageId,
          sessionToken: f.freelancerToken,
        }),
      ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
      expect(await f.t.run((ctx) => ctx.db.query("messages").collect())).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ _id: clientMessageId, status: "sent" }),
          expect.objectContaining({ _id: freelancerMessageId, status: "sent" }),
        ]),
      );
    },
  );

  it("makes a repeated close a write-free replay", async () => {
    const f = await fixture();
    await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.clientToken,
      listingId: f.listingId,
    });
    await f.t.mutation(api.service_inquiries.closeServiceInquiry, {
      inquiryId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    const before = await snapshot(f);

    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: f.inquiryId,
        sessionToken: f.freelancerToken,
      }),
    ).resolves.toEqual({ inquiryId: f.inquiryId, status: "closed" });
    expect(await snapshot(f)).toStrictEqual(before);
  });

  it("checks the stored closed status when a stale conversation is active", async () => {
    const f = await fixture();
    const conversationId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    const messageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.clientToken,
      body: "This message must remain unchanged.",
      attachmentIds: [],
    });
    await f.t.mutation(api.service_inquiries.closeServiceInquiry, {
      inquiryId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    await f.t.run((ctx) => ctx.db.patch(conversationId, { status: "active" }));
    const before = await snapshot(f);

    await expect(
      f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "Must be rejected from the closed inquiry state.",
        attachmentIds: [],
      }),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
    await expect(
      f.t.mutation(api.conversations.softDeleteMessage, {
        messageId,
        sessionToken: f.clientToken,
      }),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
    expect(await snapshot(f)).toStrictEqual(before);
  });

  it.each(["offer_sent", "accepted"] as const)(
    "rejects close from %s without writes",
    async (status) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { status }));
      const before = await snapshot(f);

      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId: f.inquiryId,
          sessionToken: f.clientToken,
        }),
      ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
      expect(await snapshot(f)).toStrictEqual(before);
    },
  );

  it("uses unavailable for invalid and unrelated IDs and forbids unusable sessions without writes", async () => {
    const f = await fixture();
    const deletedInquiryId = await f.t.run(async (ctx) => {
      const id = await ctx.db.insert("serviceInquiries", {
        listingId: f.listingId,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        status: "open",
      });
      await ctx.db.delete(id);
      return id;
    });
    const before = await snapshot(f);
    for (const inquiryId of [
      "malformed-inquiry-id",
      String(f.listingId),
      String(deletedInquiryId),
    ]) {
      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId,
          sessionToken: f.clientToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    }
    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: f.inquiryId,
        sessionToken: f.unrelatedToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: f.inquiryId,
        sessionToken: "invalid-session",
      }),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: f.inquiryId,
        sessionToken: await signSession(CLIENT_WALLET, Date.now() - 1),
      }),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
    expect(await snapshot(f)).toStrictEqual(before);
  });

  it("closes a legacy threadless inquiry while unpublished and provisions it locked on later opens and replay", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.listingId, { status: "draft", publishedAt: undefined }));
    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: f.inquiryId,
        sessionToken: f.freelancerToken,
      }),
    ).resolves.toEqual({ inquiryId: f.inquiryId, status: "closed" });
    expect(await f.t.run((ctx) => ctx.db.query("conversations").collect())).toEqual([]);

    const conversationId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    expect(await f.t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({ status: "locked" });

    await f.t.run((ctx) =>
      ctx.db.patch(f.listingId, { status: "published", publishedAt: Date.now() }),
    );
    await expect(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.clientToken,
        listingId: f.listingId,
      }),
    ).resolves.toBe(f.inquiryId);
    expect(await snapshot(f)).toMatchObject({
      inquiries: [expect.objectContaining({ _id: f.inquiryId, status: "closed" })],
      conversations: [expect.objectContaining({ _id: conversationId, status: "locked" })],
    });
  });

  it("provisions a legacy closed inquiry as locked when request replay happens first", async () => {
    const f = await fixture();
    await f.t.mutation(api.service_inquiries.closeServiceInquiry, {
      inquiryId: f.inquiryId,
      sessionToken: f.freelancerToken,
    });

    await expect(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.clientToken,
        listingId: f.listingId,
      }),
    ).resolves.toBe(f.inquiryId);
    const conversations = await f.t.run((ctx) => ctx.db.query("conversations").collect());
    expect(conversations).toHaveLength(1);
    expect(conversations[0]).toMatchObject({
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      status: "locked",
    });
  });
});
