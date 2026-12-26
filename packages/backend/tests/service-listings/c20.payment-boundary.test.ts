import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const EXTERNAL_WALLET = wallet("G", "A");
const PASSKEY_WALLET = wallet("C", "B");
const UNRELATED_WALLET = wallet("G", "C");

async function fixture(
  clientWalletType: "external_wallet" | "passkey_smart_account",
  freelancerWalletType: "external_wallet" | "passkey_smart_account",
) {
  const t = convexTest(schema, modules);
  const clientWallet = clientWalletType === "external_wallet" ? EXTERNAL_WALLET : PASSKEY_WALLET;
  const freelancerWallet =
    freelancerWalletType === "external_wallet" ? EXTERNAL_WALLET : PASSKEY_WALLET;
  const seeded = await t.run(async (ctx) => {
    const fundedJob = await seedFundedJob(ctx, {
      client: {
        walletAddress: clientWallet,
        walletType: clientWalletType,
        createdAt: 1,
      },
      freelancer: {
        walletAddress: freelancerWallet,
        walletType: freelancerWalletType,
        createdAt: 2,
      },
    });
    await ctx.db.insert("users", {
      walletAddress: UNRELATED_WALLET,
      walletType: "external_wallet",
      createdAt: 3,
    });

    await ctx.db.patch(fundedJob.clientId, { onboardingCompletedAt: 10 });
    await ctx.db.patch(fundedJob.freelancerId, { onboardingCompletedAt: 20 });
    return fundedJob;
  });

  return {
    t,
    ...seeded,
    clientWallet,
    freelancerWallet,
    clientToken: await signSession(clientWallet),
    freelancerToken: await signSession(freelancerWallet),
    unrelatedToken: await signSession(UNRELATED_WALLET),
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function paymentSnapshot(f: Fixture) {
  return await f.t.run(readPaymentSnapshot);
}

async function expectPaymentSnapshot(
  f: Fixture,
  expected: Awaited<ReturnType<typeof paymentSnapshot>>,
) {
  expect(await paymentSnapshot(f)).toStrictEqual(expected);
}

async function inquiryChatSnapshot(f: Fixture) {
  return await f.t.run(async (ctx) => ({
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
  }));
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C20 connected service inquiry payment boundary", () => {
  it.each([
    {
      clientWalletType: "external_wallet",
      freelancerWalletType: "passkey_smart_account",
    },
    {
      clientWalletType: "passkey_smart_account",
      freelancerWalletType: "external_wallet",
    },
  ] as const)(
    "keeps payment records unchanged with a $clientWalletType client and $freelancerWalletType freelancer",
    async ({ clientWalletType, freelancerWalletType }) => {
      const f = await fixture(clientWalletType, freelancerWalletType);
      const paymentBefore = await paymentSnapshot(f);
      expect(paymentBefore.escrows).toHaveLength(1);
      expect(paymentBefore.escrows[0]._id).toBe(f.escrowId);
      expect(paymentBefore.escrows[0]).toMatchObject({
        status: "funded",
        fundTxHash: "existing-fund-hash",
      });
      expect(paymentBefore.transactions).toHaveLength(1);
      expect(paymentBefore.transactions[0]).toMatchObject({
        transactionHash: "existing-fund-hash",
        type: "fund_escrow",
        status: "success",
      });

      const listingId = await f.t.mutation(api.service_listings.createServiceListingDraft, {
        sessionToken: f.freelancerToken,
        title: "Stellar interface development",
        description: "A focused service for building accessible Stellar interfaces.",
        category: "development",
      });
      const ownerArgs = { sessionToken: f.freelancerToken, listingId };
      await expectPaymentSnapshot(f, paymentBefore);
      expect(await f.t.run((ctx) => ctx.db.query("serviceInquiries").collect())).toEqual([]);

      vi.setSystemTime(FIXED_TEST_TIME + 1_000);
      await expect(
        f.t.mutation(api.service_listings.publishOwnedServiceListing, ownerArgs),
      ).resolves.toEqual({ listingId, status: "published" });
      await expectPaymentSnapshot(f, paymentBefore);

      const browseArgs = { paginationOpts: { cursor: null, numItems: 50 } };
      const browse = await f.t.query(api.service_listings.listPublishedListings, browseArgs);
      const search = await f.t.query(api.service_listings.listPublishedListings, {
        ...browseArgs,
        search: "Stellar interface",
        category: "development",
      });
      const detail = await f.t.query(api.service_listings.getPublishedListing, { listingId });
      expect(browse.page).toContainEqual(
        expect.objectContaining({ _id: listingId, title: "Stellar interface development" }),
      );
      expect(search.page).toContainEqual(expect.objectContaining({ _id: listingId }));
      expect(detail).toMatchObject({
        _id: listingId,
        title: "Stellar interface development",
        freelancer: { displayName: "Highrable participant" },
      });
      await expectPaymentSnapshot(f, paymentBefore);

      const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.clientToken,
        listingId,
      });
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({
        _id: inquiryId,
        listingId,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        status: "open",
      });
      const clientThread = await f.t.query(api.conversations.getConversationByParent, {
        parentType: "service_inquiry",
        parentId: inquiryId,
        sessionToken: f.clientToken,
      });
      const freelancerThread = await f.t.query(api.conversations.getConversationByParent, {
        parentType: "service_inquiry",
        parentId: inquiryId,
        sessionToken: f.freelancerToken,
      });
      if (!clientThread || !freelancerThread) {
        throw new Error("The request should provision a thread visible to both participants.");
      }
      expect(freelancerThread._id).toBe(clientThread._id);
      const conversationId = clientThread._id;

      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        await expect(
          f.t.query(api.conversations.getConversationsForCurrentWallet, { sessionToken }),
        ).resolves.toContainEqual(
          expect.objectContaining({
            _id: conversationId,
            parentType: "service_inquiry",
            parentId: inquiryId,
          }),
        );
      }
      await expectPaymentSnapshot(f, paymentBefore);

      const clientMessageId = await f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "I would like to discuss the interface scope.",
        attachmentIds: [],
      });
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "open" });
      await expectPaymentSnapshot(f, paymentBefore);

      const freelancerMessageId = await f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.freelancerToken,
        body: "I can help with that interface scope.",
        attachmentIds: [],
        replyToMessageId: clientMessageId,
      });
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "open" });
      await expectPaymentSnapshot(f, paymentBefore);

      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        await expect(
          f.t.query(api.conversations.getMessagesForConversation, {
            conversationId,
            sessionToken,
          }),
        ).resolves.toEqual([
          expect.objectContaining({
            _id: clientMessageId,
            parentType: "service_inquiry",
            parentId: inquiryId,
            senderWallet: f.clientWallet,
            senderWalletType: clientWalletType,
            senderRole: "client",
            body: "I would like to discuss the interface scope.",
          }),
          expect.objectContaining({
            _id: freelancerMessageId,
            parentType: "service_inquiry",
            parentId: inquiryId,
            senderWallet: f.freelancerWallet,
            senderWalletType: freelancerWalletType,
            senderRole: "freelancer",
            body: "I can help with that interface scope.",
            replyToMessageId: clientMessageId,
          }),
        ]);
        await f.t.mutation(api.conversations.markConversationRead, {
          conversationId,
          sessionToken,
          lastReadMessageId: freelancerMessageId,
        });
      }
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeReplay = await inquiryChatSnapshot(f);
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.clientToken,
          listingId,
        }),
      ).resolves.toBe(inquiryId);
      expect(
        await f.t.query(api.conversations.getConversationByParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.freelancerToken,
        }),
      ).toMatchObject({ _id: conversationId });
      expect(await inquiryChatSnapshot(f)).toStrictEqual(beforeReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeDeniedAccess = await inquiryChatSnapshot(f);
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId,
          sessionToken: f.unrelatedToken,
        }),
      ).resolves.toBeNull();
      await expect(
        f.t.query(api.conversations.getConversationByParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.unrelatedToken,
        }),
      ).resolves.toBeNull();
      await expect(
        f.t.query(api.conversations.getConversationsForCurrentWallet, {
          sessionToken: f.unrelatedToken,
        }),
      ).resolves.not.toContainEqual(expect.objectContaining({ _id: conversationId }));
      await expect(
        f.t.query(api.conversations.getUnreadConversationCount, {
          sessionToken: f.unrelatedToken,
        }),
      ).resolves.toBe(0);
      await expect(
        f.t.query(api.conversations.getMessagesForConversation, {
          conversationId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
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
          lastReadMessageId: freelancerMessageId,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.mutation(api.conversations.softDeleteMessage, {
          messageId: clientMessageId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId,
          sessionToken: f.unrelatedToken,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      expect(await inquiryChatSnapshot(f)).toStrictEqual(beforeDeniedAccess);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeClose = await inquiryChatSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId,
          sessionToken: f.freelancerToken,
        }),
      ).resolves.toEqual({ inquiryId, status: "closed" });
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "closed" });
      expect(await f.t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
        status: "locked",
      });
      const closedSnapshot = await inquiryChatSnapshot(f);
      expect(closedSnapshot.inquiries).toStrictEqual([
        { ...beforeClose.inquiries[0], status: "closed" },
      ]);
      expect(closedSnapshot.conversations).toStrictEqual([
        { ...beforeClose.conversations[0], status: "locked", updatedAt: FIXED_TEST_TIME + 1_000 },
      ]);
      expect(closedSnapshot.participants).toStrictEqual(beforeClose.participants);
      expect(closedSnapshot.messages).toStrictEqual(beforeClose.messages);
      expect(closedSnapshot.reads).toStrictEqual(beforeClose.reads);

      const beforeClosedWrites = await inquiryChatSnapshot(f);
      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        await expect(
          f.t.query(api.conversations.getMessagesForConversation, {
            conversationId,
            sessionToken,
          }),
        ).resolves.toEqual([
          expect.objectContaining({
            _id: clientMessageId,
            body: "I would like to discuss the interface scope.",
          }),
          expect.objectContaining({ _id: freelancerMessageId, replyToMessageId: clientMessageId }),
        ]);
      }
      await expect(
        f.t.mutation(api.conversations.sendMessage, {
          conversationId,
          sessionToken: f.clientToken,
          body: "A closed inquiry cannot accept a new message.",
          attachmentIds: [],
        }),
      ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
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
      expect(await inquiryChatSnapshot(f)).toStrictEqual(beforeClosedWrites);

      const beforeClosedReplay = await inquiryChatSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId,
          sessionToken: f.freelancerToken,
        }),
      ).resolves.toEqual({ inquiryId, status: "closed" });
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.clientToken,
          listingId,
        }),
      ).resolves.toBe(inquiryId);
      expect(await inquiryChatSnapshot(f)).toStrictEqual(beforeClosedReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      vi.setSystemTime(FIXED_TEST_TIME + 2_000);
      await expect(
        f.t.mutation(api.service_listings.unpublishOwnedServiceListing, ownerArgs),
      ).resolves.toEqual({ listingId, status: "draft" });
      const hiddenBrowse = await f.t.query(api.service_listings.listPublishedListings, browseArgs);
      const hiddenSearch = await f.t.query(api.service_listings.listPublishedListings, {
        ...browseArgs,
        search: "Stellar interface",
        category: "development",
      });
      await expect(
        f.t.query(api.service_listings.getPublishedListing, { listingId }),
      ).resolves.toBeNull();
      expect(hiddenBrowse.page.some((listing) => listing._id === listingId)).toBe(false);
      expect(hiddenSearch.page.some((listing) => listing._id === listingId)).toBe(false);
      await expect(
        f.t.query(api.conversations.getConversationByParent, {
          parentType: "service_inquiry",
          parentId: inquiryId,
          sessionToken: f.clientToken,
        }),
      ).resolves.toMatchObject({ _id: conversationId, status: "locked" });
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.clientToken,
          listingId,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      expect(await inquiryChatSnapshot(f)).toStrictEqual(beforeClosedReplay);
      await expectPaymentSnapshot(f, paymentBefore);
    },
  );
});
