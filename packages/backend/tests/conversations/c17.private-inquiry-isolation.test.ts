import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { SESSION_SECRET, signSession, wallet } from "../service-listings/sessions";

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const clientWallet = wallet("G", "A");
    const freelancerWallet = wallet("C", "B");
    const unrelatedWallet = wallet("G", "C");
    const clientId = await ctx.db.insert("users", {
      walletAddress: clientWallet,
      walletType: "external_wallet",
      onboardingCompletedAt: 100,
      createdAt: 1,
    });
    const freelancerId = await ctx.db.insert("users", {
      walletAddress: freelancerWallet,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 200,
      createdAt: 2,
    });
    await ctx.db.insert("users", {
      walletAddress: unrelatedWallet,
      walletType: "external_wallet",
      createdAt: 3,
    });
    const firstListingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "First listing",
      description: "The first private inquiry listing.",
      category: "development",
      status: "published",
      publishedAt: 10,
      createdAt: 5,
      updatedAt: 10,
    });
    const secondListingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Second listing",
      description: "The second private inquiry listing.",
      category: "design",
      status: "published",
      publishedAt: 11,
      createdAt: 6,
      updatedAt: 11,
    });
    return {
      clientWallet,
      freelancerWallet,
      unrelatedWallet,
      clientId,
      firstListingId,
      secondListingId,
    };
  });

  return {
    t,
    ...seeded,
    clientToken: await signSession(seeded.clientWallet),
    freelancerToken: await signSession(seeded.freelancerWallet),
    unrelatedToken: await signSession(seeded.unrelatedWallet),
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function createInquiryConversation(f: Fixture, listingId: Fixture["firstListingId"]) {
  const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
    listingId,
    sessionToken: f.clientToken,
  });
  const conversationId = await f.t.query(api.conversations.getConversationByParent, {
    parentType: "service_inquiry",
    parentId: inquiryId,
    sessionToken: f.clientToken,
  });

  expect(conversationId).not.toBeNull();
  return { inquiryId, conversationId: conversationId!._id };
}

async function snapshot(f: Fixture) {
  return await f.t.run(async (ctx) => ({
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
    attachments: await ctx.db.query("attachments").collect(),
    attachmentAccessLogs: await ctx.db.query("attachmentAccessLogs").collect(),
    escrows: await ctx.db.query("escrows").collect(),
    transactions: await ctx.db.query("transactions").collect(),
  }));
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C17 private service inquiry isolation", () => {
  it("keeps two listings for the same participants in separate threads", async () => {
    const f = await fixture();
    const first = await createInquiryConversation(f, f.firstListingId);
    const second = await createInquiryConversation(f, f.secondListingId);

    expect(first.inquiryId).not.toBe(second.inquiryId);
    expect(first.conversationId).not.toBe(second.conversationId);

    const firstMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId: first.conversationId,
      sessionToken: f.clientToken,
      body: "This message belongs to the first listing.",
      attachmentIds: [],
      metadata: { listing: "first" },
    });
    const firstFreelancerMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId: first.conversationId,
      sessionToken: f.freelancerToken,
      body: "The freelancer reply stays in the first listing.",
      attachmentIds: [],
    });
    const secondMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId: second.conversationId,
      sessionToken: f.freelancerToken,
      body: "This message belongs to the second listing.",
      attachmentIds: [],
      metadata: { listing: "second" },
    });

    for (const sessionToken of [f.clientToken, f.freelancerToken]) {
      await expect(
        f.t.query(api.conversations.getMessagesForConversation, {
          conversationId: first.conversationId,
          sessionToken,
        }),
      ).resolves.toEqual([
        expect.objectContaining({ _id: firstMessageId, parentId: first.inquiryId }),
        expect.objectContaining({ _id: firstFreelancerMessageId, parentId: first.inquiryId }),
      ]);
      await expect(
        f.t.query(api.conversations.getMessagesForConversation, {
          conversationId: second.conversationId,
          sessionToken,
        }),
      ).resolves.toEqual([
        expect.objectContaining({ _id: secondMessageId, parentId: second.inquiryId }),
      ]);
    }

    const beforeDeniedCrossThreadWrites = await snapshot(f);
    await expect(
      f.t.mutation(api.conversations.sendMessage, {
        conversationId: second.conversationId,
        sessionToken: f.clientToken,
        body: "This reply points to another inquiry.",
        attachmentIds: [],
        replyToMessageId: firstMessageId,
      }),
    ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
    await expect(
      f.t.mutation(api.conversations.markConversationRead, {
        conversationId: second.conversationId,
        sessionToken: f.clientToken,
        lastReadMessageId: firstMessageId,
      }),
    ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
    expect(await snapshot(f)).toEqual(beforeDeniedCrossThreadWrites);

    const sameThreadReplyId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId: second.conversationId,
      sessionToken: f.clientToken,
      body: "This reply stays with the second listing.",
      attachmentIds: [],
      replyToMessageId: secondMessageId,
    });
    await f.t.mutation(api.conversations.markConversationRead, {
      conversationId: second.conversationId,
      sessionToken: f.clientToken,
      lastReadMessageId: sameThreadReplyId,
    });
    await expect(
      f.t.query(api.conversations.getMessagesForConversation, {
        conversationId: first.conversationId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toEqual([
      expect.objectContaining({ _id: firstMessageId, parentId: first.inquiryId }),
      expect.objectContaining({ _id: firstFreelancerMessageId, parentId: first.inquiryId }),
    ]);
    await expect(
      f.t.query(api.conversations.getMessagesForConversation, {
        conversationId: second.conversationId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toHaveLength(2);
    await expect(
      f.t.query(api.conversations.getUnreadConversationCount, {
        sessionToken: f.clientToken,
      }),
    ).resolves.toBe(1);
  });

  it("hides open and closed inquiry chat from an unrelated verified account", async () => {
    const f = await fixture();
    const open = await createInquiryConversation(f, f.firstListingId);
    const closed = await createInquiryConversation(f, f.secondListingId);
    const openMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId: open.conversationId,
      sessionToken: f.clientToken,
      body: "Open inquiry remains private.",
      attachmentIds: [],
    });
    const closedMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId: closed.conversationId,
      sessionToken: f.clientToken,
      body: "Closed inquiry history remains private.",
      attachmentIds: [],
    });
    await f.t.mutation(api.service_inquiries.closeServiceInquiry, {
      inquiryId: closed.inquiryId,
      sessionToken: f.clientToken,
    });
    await f.t.run(async (ctx) => {
      for (const conversationId of [open.conversationId, closed.conversationId]) {
        const conversation = await ctx.db.get(conversationId);
        expect(conversation).not.toBeNull();
        await ctx.db.patch(conversationId, {
          participantWallets: [...conversation!.participantWallets, f.unrelatedWallet],
        });
        await ctx.db.insert("conversationParticipants", {
          conversationId,
          walletAddress: f.unrelatedWallet,
          walletType: "external_wallet",
          status: "active",
          joinedAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
    });

    const directConversationId = await f.t.mutation(api.conversations.startDirectConversation, {
      sessionToken: f.unrelatedToken,
      otherUserId: f.clientId,
    });
    await f.t.mutation(api.conversations.sendMessage, {
      conversationId: directConversationId,
      sessionToken: f.clientToken,
      body: "A legitimate unread direct message.",
      attachmentIds: [],
    });

    await expect(
      f.t.query(api.conversations.getConversationsForCurrentWallet, {
        sessionToken: f.unrelatedToken,
      }),
    ).resolves.toEqual([expect.objectContaining({ _id: directConversationId, unread: true })]);
    await expect(
      f.t.query(api.conversations.getUnreadConversationCount, {
        sessionToken: f.unrelatedToken,
      }),
    ).resolves.toBe(1);

    for (const conversationId of [open.conversationId, closed.conversationId]) {
      const messageId = conversationId === open.conversationId ? openMessageId : closedMessageId;
      await expect(
        f.t.query(api.conversations.getConversationByParent, {
          parentType: "service_inquiry",
          parentId: conversationId === open.conversationId ? open.inquiryId : closed.inquiryId,
          sessionToken: f.unrelatedToken,
        }),
      ).resolves.toBeNull();
      await expect(
        f.t.mutation(api.conversations.getOrCreateConversationForParent, {
          parentType: "service_inquiry",
          parentId: conversationId === open.conversationId ? open.inquiryId : closed.inquiryId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.query(api.conversations.getConversation, {
          conversationId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.query(api.conversations.getConversationParticipants, {
          conversationId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.query(api.conversations.getMessagesForConversation, {
          conversationId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.query(api.conversations.getMessagesPage, {
          conversationId,
          sessionToken: f.unrelatedToken,
          paginationOpts: { numItems: 10, cursor: null },
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });

      const beforeDeniedWrites = await snapshot(f);
      await expect(
        f.t.mutation(api.conversations.sendMessage, {
          conversationId,
          sessionToken: f.unrelatedToken,
          body: "An unrelated account cannot send.",
          attachmentIds: [],
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.mutation(api.conversations.markConversationRead, {
          conversationId,
          sessionToken: f.unrelatedToken,
          lastReadMessageId: messageId,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.mutation(api.conversations.softDeleteMessage, {
          messageId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      expect(await snapshot(f)).toEqual(beforeDeniedWrites);
    }
  });

  it("rejects every attachment association path without changing chat or attachment records", async () => {
    const f = await fixture();
    const { conversationId } = await createInquiryConversation(f, f.firstListingId);
    const messageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.clientToken,
      body: "Text-only inquiry message.",
      attachmentIds: [],
    });
    const { attachmentId, storageId } = await f.t.run(async (ctx) => ({
      attachmentId: await ctx.db.insert("attachments", {
        type: "document",
        name: "Existing file.pdf",
        size: 5,
        uploadedByWallet: f.clientWallet,
        ownerRole: "client",
        parentType: "unknown",
        visibility: "private",
        status: "active",
        protectionMode: "standard",
        downloadAllowed: true,
        previewAllowed: true,
        watermarkEnabled: false,
        accessLoggingEnabled: false,
        createdAt: 20,
        updatedAt: 20,
      }),
      storageId: await ctx.storage.store(new Blob(["file"], { type: "application/pdf" })),
    }));
    const beforeDeniedAssociations = await snapshot(f);

    await expect(
      f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "An inquiry message cannot carry a file.",
        attachmentIds: [attachmentId],
      }),
    ).rejects.toThrow("cannot include attachments");
    await expect(
      f.t.mutation(api.attachments.attachFilesToParent, {
        attachmentIds: [attachmentId],
        walletAddress: f.clientWallet,
        parentType: "chat_message",
        parentId: messageId,
        sessionToken: f.clientToken,
      }),
    ).rejects.toThrow("cannot include attachments");
    await expect(
      f.t.mutation(api.attachments.saveUploadedAttachment, {
        storageId,
        uploadedByWallet: f.clientWallet,
        ownerRole: "client",
        parentType: "chat_message",
        parentId: messageId,
        name: "Uploaded file.pdf",
        size: 4,
        mimeType: "application/pdf",
        type: "pdf",
        sessionToken: f.clientToken,
        context: "chat",
      }),
    ).rejects.toThrow("cannot include attachments");
    await expect(
      f.t.mutation(api.attachments.createExternalAttachment, {
        externalUrl: "https://example.com/proposal",
        uploadedByWallet: f.clientWallet,
        ownerRole: "client",
        parentType: "chat_message",
        parentId: messageId,
        type: "link",
        sessionToken: f.clientToken,
        context: "chat",
      }),
    ).rejects.toThrow("cannot include attachments");
    expect(await snapshot(f)).toEqual(beforeDeniedAssociations);
  });
});
