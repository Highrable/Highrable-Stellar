import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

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
    const unrelatedId = await ctx.db.insert("users", {
      walletAddress: unrelatedWallet,
      walletType: "external_wallet",
      createdAt: 3,
    });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Current private inquiry listing title",
      description: "A listing used to verify private inquiry chat behavior.",
      category: "development",
      status: "published",
      publishedAt: 10,
      createdAt: 5,
      updatedAt: 10,
    });
    const inquiryId = await ctx.db.insert("serviceInquiries", {
      listingId,
      clientId,
      freelancerId,
      status: "open",
    });
    return {
      clientWallet,
      freelancerWallet,
      unrelatedWallet,
      clientId,
      freelancerId,
      unrelatedId,
      listingId,
      inquiryId,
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

async function snapshot(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => ({
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
    attachments: await ctx.db.query("attachments").collect(),
    escrows: await ctx.db.query("escrows").collect(),
    transactions: await ctx.db.query("transactions").collect(),
  }));
}

async function seedConversation(
  f: Awaited<ReturnType<typeof fixture>>,
  overrides: Partial<{
    parentId: string;
    clientWallet: string;
    freelancerWallet: string;
    participantWallets: string[];
  }> = {},
) {
  return await f.t.run(
    async (ctx) =>
      await ctx.db.insert("conversations", {
        parentType: "service_inquiry",
        parentId: overrides.parentId ?? f.inquiryId,
        participantWallets:
          overrides.participantWallets ?? [f.clientWallet, f.freelancerWallet].sort(),
        clientWallet: overrides.clientWallet ?? f.clientWallet,
        freelancerWallet: overrides.freelancerWallet ?? f.freelancerWallet,
        status: "active",
        title: "Stored legacy title",
        createdByWallet: f.clientWallet,
        createdAt: 15,
        updatedAt: 15,
      }),
  );
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C06 private service inquiry chat", () => {
  it("lets both stored participants open and retry one text thread, preserving listing context after unpublishing", async () => {
    const f = await fixture();
    const clientConversationId = await f.t.mutation(
      api.conversations.getOrCreateConversationForParent,
      {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.clientToken,
        title: "Caller supplied title",
        metadata: { caller: "ignored" },
      },
    );
    await f.t.run((ctx) => ctx.db.patch(f.listingId, { status: "draft", publishedAt: undefined }));
    const freelancerConversationId = await f.t.mutation(
      api.conversations.getOrCreateConversationForParent,
      {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.freelancerToken,
        title: "Other caller title",
        metadata: { caller: "also ignored" },
      },
    );
    const retryId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      sessionToken: f.clientToken,
    });

    expect(freelancerConversationId).toBe(clientConversationId);
    expect(retryId).toBe(clientConversationId);
    const stored = await f.t.run(async (ctx) => ({
      conversation: await ctx.db.get(clientConversationId),
      participants: await ctx.db
        .query("conversationParticipants")
        .withIndex("by_wallet_updated", (q) => q.eq("walletAddress", f.clientWallet))
        .collect(),
    }));
    expect(stored.conversation).toMatchObject({
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      title: "Current private inquiry listing title",
      clientWallet: f.clientWallet,
      freelancerWallet: f.freelancerWallet,
      participantWallets: [f.clientWallet, f.freelancerWallet].sort(),
    });
    expect(stored.conversation?.metadata).toBeUndefined();
    expect(stored.conversation?.participantWalletTypes).toEqual([
      { walletAddress: f.clientWallet, walletType: "external_wallet" },
      { walletAddress: f.freelancerWallet, walletType: "passkey_smart_account" },
    ]);
    expect(stored.participants).toHaveLength(1);
    const membershipRows = await f.t.run((ctx) =>
      ctx.db
        .query("conversationParticipants")
        .withIndex("by_conversation_wallet", (q) => q.eq("conversationId", clientConversationId))
        .collect(),
    );
    expect(
      membershipRows
        .map(({ walletAddress, walletType, status }) => ({ walletAddress, walletType, status }))
        .sort((left, right) => left.walletAddress.localeCompare(right.walletAddress)),
    ).toEqual(
      [
        { walletAddress: f.clientWallet, walletType: "external_wallet", status: "active" },
        {
          walletAddress: f.freelancerWallet,
          walletType: "passkey_smart_account",
          status: "active",
        },
      ].sort((left, right) => left.walletAddress.localeCompare(right.walletAddress)),
    );
    await expect(
      f.t.query(api.conversations.getConversationByParent, {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.freelancerToken,
      }),
    ).resolves.toMatchObject({ _id: clientConversationId });
  });

  it("supports text, same-thread replies, pagination, inbox visibility, unread tracking, and author deletion", async () => {
    const f = await fixture();
    const conversationId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    const firstMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.clientToken,
      body: "Could you help with the listing?",
      attachmentIds: [],
    });
    const replyId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.freelancerToken,
      body: "Yes, I can help.",
      attachmentIds: [],
      replyToMessageId: firstMessageId,
    });
    const latestId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.clientToken,
      body: "Great, thank you.",
      attachmentIds: [],
    });
    const retryId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      sessionToken: f.freelancerToken,
    });
    expect(retryId).toBe(conversationId);

    const messages = await f.t.query(api.conversations.getMessagesForConversation, {
      conversationId,
      sessionToken: f.freelancerToken,
    });
    expect(
      messages.map(({ body, senderRole, senderWalletType }) => ({
        body,
        senderRole,
        senderWalletType,
      })),
    ).toEqual([
      {
        body: "Could you help with the listing?",
        senderRole: "client",
        senderWalletType: "external_wallet",
      },
      {
        body: "Yes, I can help.",
        senderRole: "freelancer",
        senderWalletType: "passkey_smart_account",
      },
      { body: "Great, thank you.", senderRole: "client", senderWalletType: "external_wallet" },
    ]);
    expect(messages[1]?.replyToMessageId).toBe(firstMessageId);
    expect(replyId).not.toBe(firstMessageId);

    const page = await f.t.query(api.conversations.getMessagesPage, {
      conversationId,
      sessionToken: f.clientToken,
      paginationOpts: { numItems: 2, cursor: null },
    });
    expect(page.page.map(({ _id }) => _id)).toEqual([replyId, latestId]);

    const clientInbox = await f.t.query(api.conversations.getConversationsForCurrentWallet, {
      sessionToken: f.clientToken,
    });
    const freelancerInbox = await f.t.query(api.conversations.getConversationsForCurrentWallet, {
      sessionToken: f.freelancerToken,
    });
    expect(clientInbox).toHaveLength(1);
    expect(freelancerInbox).toHaveLength(1);
    expect(clientInbox[0]).toMatchObject({
      _id: conversationId,
      parentType: "service_inquiry",
      unread: false,
    });
    expect(freelancerInbox[0]).toMatchObject({ _id: conversationId, unread: true });
    expect(
      await f.t.query(api.conversations.getUnreadConversationCount, {
        sessionToken: f.freelancerToken,
      }),
    ).toBe(1);

    await f.t.mutation(api.conversations.markConversationRead, {
      conversationId,
      sessionToken: f.freelancerToken,
      lastReadMessageId: latestId,
    });
    expect(
      await f.t.query(api.conversations.getUnreadConversationCount, {
        sessionToken: f.freelancerToken,
      }),
    ).toBe(0);
    await expect(
      f.t.mutation(api.conversations.softDeleteMessage, {
        messageId: firstMessageId,
        sessionToken: f.freelancerToken,
      }),
    ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
    await expect(
      f.t.mutation(api.conversations.softDeleteMessage, {
        messageId: firstMessageId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toBe(true);
    const afterDelete = await f.t.query(api.conversations.getMessagesForConversation, {
      conversationId,
      sessionToken: f.freelancerToken,
    });
    expect(afterDelete.find(({ _id }) => _id === firstMessageId)).toMatchObject({
      status: "deleted",
      body: "",
    });
  });

  it("returns unavailable for unrelated and malformed inquiry lookups and hides private inbox rows", async () => {
    const f = await fixture();
    const conversationId = await seedConversation(f);
    await expect(
      f.t.query(api.conversations.getConversationByParent, {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.unrelatedToken,
      }),
    ).resolves.toBeNull();
    await expect(
      f.t.query(api.conversations.getConversationByParent, {
        parentType: "service_inquiry",
        parentId: "malformed-inquiry-id",
        sessionToken: f.clientToken,
      }),
    ).resolves.toBeNull();
    await expect(
      f.t.query(api.conversations.getConversationByParent, {
        parentType: "service_inquiry",
        parentId: f.listingId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toBeNull();
    const beforeInvalidParentMutation = await snapshot(f.t);
    for (const parentId of ["malformed-inquiry-id", f.listingId]) {
      await expect(
        f.t.mutation(api.conversations.getOrCreateConversationForParent, {
          parentType: "service_inquiry",
          parentId,
          sessionToken: f.clientToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    }
    expect(await snapshot(f.t)).toEqual(beforeInvalidParentMutation);
    await expect(
      f.t.mutation(api.conversations.getOrCreateConversationForParent, {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.unrelatedToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    await expect(
      f.t.query(api.conversations.getConversation, {
        conversationId,
        sessionToken: f.unrelatedToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND", message: "Conversation not found." } });
    await expect(
      f.t.query(api.conversations.getMessagesForConversation, {
        conversationId,
        sessionToken: f.unrelatedToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND", message: "Conversation not found." } });
    await expect(
      f.t.query(api.conversations.getConversationsForCurrentWallet, {
        sessionToken: f.unrelatedToken,
      }),
    ).resolves.toEqual([]);
  });

  it("rejects invalid or expired sessions without changing inquiry or chat records", async () => {
    const f = await fixture();
    const conversationId = await seedConversation(f);
    const before = await snapshot(f.t);
    const sessions = [
      "",
      "invalid-token",
      await signSession(f.clientWallet, Date.now() - 1),
      await signSession(f.clientWallet, Date.now() + 60_000, "another-session-secret-long-enough"),
      await signSession(wallet("G", "Z")),
    ];

    for (const sessionToken of sessions) {
      await expect(
        f.t.query(api.conversations.getConversationByParent, {
          parentType: "service_inquiry",
          parentId: f.inquiryId,
          sessionToken,
        }),
      ).rejects.toThrow();
      await expect(
        f.t.mutation(api.conversations.sendMessage, {
          conversationId,
          sessionToken,
          body: "Should not be written",
          attachmentIds: [],
        }),
      ).rejects.toThrow();
    }
    expect(await snapshot(f.t)).toEqual(before);
  });

  it("hides mismatched inquiry to conversation associations from every conversation lookup", async () => {
    const f = await fixture();
    const conversationId = await seedConversation(f, {
      freelancerWallet: wallet("G", "Z"),
      participantWallets: [f.clientWallet, f.freelancerWallet],
    });
    await expect(
      f.t.query(api.conversations.getConversationByParent, {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toBeNull();
    await expect(
      f.t.query(api.conversations.getConversationParticipants, {
        conversationId,
        sessionToken: f.clientToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    await expect(
      f.t.query(api.conversations.getConversationsForCurrentWallet, {
        sessionToken: f.clientToken,
      }),
    ).resolves.toEqual([]);
    await expect(
      f.t.query(api.conversations.getUnreadConversationCount, {
        sessionToken: f.clientToken,
      }),
    ).resolves.toBe(0);
    const beforeRejectedWrite = await snapshot(f.t);
    await expect(
      f.t.mutation(api.conversations.getOrCreateConversationForParent, {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.clientToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    await expect(
      f.t.mutation(api.conversations.markConversationRead, {
        conversationId,
        sessionToken: f.clientToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    expect(await snapshot(f.t)).toEqual(beforeRejectedWrite);
  });

  it("rejects attachment sends and all attachment association paths atomically", async () => {
    const f = await fixture();
    const conversationId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    const parentMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.clientToken,
      body: "Text only",
      attachmentIds: [],
    });
    const { attachmentId, legacyAttachmentId, storageId } = await f.t.run(async (ctx) => {
      const attachmentId = await ctx.db.insert("attachments", {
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
      });
      const legacyAttachmentId = await ctx.db.insert("attachments", {
        type: "document",
        name: "Legacy file.pdf",
        size: 5,
        uploadedByWallet: f.clientWallet,
        ownerRole: "client",
        parentType: "chat_message",
        parentId: parentMessageId,
        visibility: "participants",
        status: "active",
        protectionMode: "standard",
        downloadAllowed: true,
        previewAllowed: true,
        watermarkEnabled: false,
        accessLoggingEnabled: false,
        createdAt: 19,
        updatedAt: 19,
      });
      await ctx.db.patch(parentMessageId, { attachmentIds: [legacyAttachmentId] });
      return {
        attachmentId,
        legacyAttachmentId,
        storageId: await ctx.storage.store(new Blob(["file"], { type: "application/pdf" })),
      };
    });
    const before = await snapshot(f.t);

    await expect(
      f.t.query(api.attachments.getById, {
        attachmentId: legacyAttachmentId,
        viewerWallet: f.clientWallet,
        sessionToken: f.clientToken,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND", message: "Attachment not found." } });
    const inquiryMessages = await f.t.query(api.conversations.getMessagesForConversation, {
      conversationId,
      sessionToken: f.clientToken,
    });
    expect(inquiryMessages[0]?.attachments).toEqual([]);

    await expect(
      f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "File is not allowed",
        attachmentIds: [attachmentId],
      }),
    ).rejects.toThrow("cannot include attachments");
    await expect(
      f.t.mutation(api.attachments.saveUploadedAttachment, {
        storageId,
        uploadedByWallet: f.clientWallet,
        ownerRole: "client",
        parentType: "chat_message",
        parentId: parentMessageId,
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
        parentId: parentMessageId,
        type: "link",
        sessionToken: f.clientToken,
        context: "chat",
      }),
    ).rejects.toThrow("cannot include attachments");
    await expect(
      f.t.mutation(api.attachments.attachFilesToParent, {
        attachmentIds: [attachmentId],
        walletAddress: f.clientWallet,
        parentType: "chat_message",
        parentId: parentMessageId,
        sessionToken: f.clientToken,
      }),
    ).rejects.toThrow("cannot include attachments");
    expect(await snapshot(f.t)).toEqual(before);
  });

  it("rejects cross-thread replies and read cursors without creating partial writes", async () => {
    const f = await fixture();
    const conversationId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "service_inquiry",
      parentId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    const otherInquiryId = await f.t.run((ctx) =>
      ctx.db.insert("serviceInquiries", {
        listingId: f.listingId,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        status: "open",
      }),
    );
    const otherConversationId = await f.t.run((ctx) =>
      ctx.db.insert("conversations", {
        parentType: "service_inquiry",
        parentId: otherInquiryId,
        participantWallets: [f.clientWallet, f.freelancerWallet].sort(),
        clientWallet: f.clientWallet,
        freelancerWallet: f.freelancerWallet,
        status: "active",
        createdByWallet: f.clientWallet,
        createdAt: 20,
        updatedAt: 20,
      }),
    );
    const otherMessageId = await f.t.run((ctx) =>
      ctx.db.insert("messages", {
        conversationId: otherConversationId,
        parentType: "service_inquiry",
        parentId: otherInquiryId,
        senderWallet: f.clientWallet,
        senderWalletType: "external_wallet",
        senderRole: "client",
        kind: "user",
        body: "Other inquiry message",
        attachmentIds: [],
        status: "sent",
        createdAt: 21,
        updatedAt: 21,
      }),
    );
    const before = await snapshot(f.t);

    await expect(
      f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "Invalid reply",
        attachmentIds: [],
        replyToMessageId: otherMessageId,
      }),
    ).rejects.toThrow("no longer available");
    await expect(
      f.t.mutation(api.conversations.markConversationRead, {
        conversationId,
        sessionToken: f.clientToken,
        lastReadMessageId: otherMessageId,
      }),
    ).rejects.toThrow("does not belong to this conversation");
    expect(await snapshot(f.t)).toEqual(before);
  });
});
