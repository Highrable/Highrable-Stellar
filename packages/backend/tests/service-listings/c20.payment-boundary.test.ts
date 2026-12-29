import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const EXTERNAL_WALLET = wallet("G", "A");
const PASSKEY_WALLET = wallet("C", "B");
const UNRELATED_WALLET = wallet("G", "C");
const STABLECOIN_CONTRACT_ID = new Asset("USDC", Keypair.random().publicKey()).contractId(
  Networks.TESTNET,
);
const OFFER_TERMS = {
  scope: "Review the service request flow.",
  deliverables: "Written audit and prioritized fixes.",
  amount: "125.01",
  assetContractId: STABLECOIN_CONTRACT_ID,
  deliveryDeadlineAt: FIXED_TEST_TIME + 7 * 86_400_000,
  reviewWindowSeconds: 172_800,
};
const REVISED_OFFER_TERMS = {
  ...OFFER_TERMS,
  scope: "Review the service request and offer flows.",
  deliverables: "Written audit, prioritized fixes, and a handoff call.",
  amount: "130.25",
};
const REPROPOSED_OFFER_TERMS = {
  ...REVISED_OFFER_TERMS,
  scope: "Review the request, offer, and acceptance flows.",
  amount: "140.5",
};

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

function expectFundedPaymentFixture(snapshot: Awaited<ReturnType<typeof paymentSnapshot>>) {
  expect(snapshot.escrows).toHaveLength(1);
  expect(snapshot.escrows[0]).toMatchObject({
    status: "funded",
    fundTxHash: "existing-fund-hash",
  });
  expect(snapshot.transactions).toHaveLength(1);
  expect(snapshot.transactions[0]).toMatchObject({
    transactionHash: "existing-fund-hash",
    type: "fund_escrow",
    status: "success",
  });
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

async function offerWorkflowSnapshot(f: Fixture) {
  return await f.t.run(async (ctx) => ({
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    offers: await ctx.db.query("serviceOffers").collect(),
    versions: await ctx.db.query("serviceOfferVersions").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
  }));
}

async function openOfferInquiry(
  f: Fixture,
  paymentBefore: Awaited<ReturnType<typeof paymentSnapshot>>,
) {
  const listingId = await f.t.mutation(api.service_listings.createServiceListingDraft, {
    sessionToken: f.freelancerToken,
    title: "Stellar interface development",
    description: "A focused service for building accessible Stellar interfaces.",
    category: "development",
  });
  await expectPaymentSnapshot(f, paymentBefore);

  const ownerArgs = { sessionToken: f.freelancerToken, listingId };
  await expect(
    f.t.mutation(api.service_listings.publishOwnedServiceListing, ownerArgs),
  ).resolves.toEqual({ listingId, status: "published" });
  await expectPaymentSnapshot(f, paymentBefore);

  const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
    sessionToken: f.clientToken,
    listingId,
  });
  await expectPaymentSnapshot(f, paymentBefore);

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
  if (!clientThread || !freelancerThread || clientThread._id !== freelancerThread._id) {
    throw new Error("The request should provision one thread visible to both participants.");
  }

  return { inquiryId, listingId, conversationId: clientThread._id };
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
  vi.stubEnv("NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE", Networks.TESTNET);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", STABLECOIN_CONTRACT_ID);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_DECIMALS", "7");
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

describe("C18 connected service offer payment boundary", () => {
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
    "preserves payment records through offer acceptance for a $clientWalletType client and $freelancerWalletType freelancer",
    async ({ clientWalletType, freelancerWalletType }) => {
      const f = await fixture(clientWalletType, freelancerWalletType);
      const paymentBefore = await paymentSnapshot(f);
      expectFundedPaymentFixture(paymentBefore);
      const { inquiryId, listingId, conversationId } = await openOfferInquiry(f, paymentBefore);

      const firstProposal = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId,
        sessionToken: f.freelancerToken,
        operationId: "c18-proposal-v1",
        terms: OFFER_TERMS,
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "offer_sent" });

      const pendingOffer = await f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId,
        sessionToken: f.clientToken,
      });
      expect(pendingOffer?.offer?.versions).toEqual([
        expect.objectContaining({ versionNumber: 1, terms: OFFER_TERMS }),
      ]);
      const pendingSnapshot = await offerWorkflowSnapshot(f);
      await expect(
        f.t.query(internal.service_inquiries.queries.requireAcceptedServiceOfferVersion, {
          inquiryId,
          listingId,
          offerId: firstProposal.offerId,
          clientId: f.clientId,
          freelancerId: f.freelancerId,
          expectedVersion: 1,
          expectedTerms: OFFER_TERMS,
        }),
      ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(pendingSnapshot);
      await expectPaymentSnapshot(f, paymentBefore);

      const agreementMessageId = await f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "I agree to the $125.01 price in version 1.",
        attachmentIds: [],
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "offer_sent" });
      expect(await f.t.run((ctx) => ctx.db.get(firstProposal.offerId))).toMatchObject({
        currentVersion: 1,
      });
      const pendingVersions = await f.t.run((ctx) =>
        ctx.db.query("serviceOfferVersions").collect(),
      );
      expect(pendingVersions).toHaveLength(1);
      expect(pendingVersions[0]).toMatchObject({
        versionNumber: 1,
        proposalOperationId: "c18-proposal-v1",
      });
      expect(pendingVersions[0]).not.toHaveProperty("decision");
      expect(agreementMessageId).toBeTruthy();

      const firstDecline = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        inquiryId,
        offerId: firstProposal.offerId,
        sessionToken: f.clientToken,
        operationId: "c18-decision-v1-declined",
        expectedVersion: 1,
        decision: "declined",
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(firstDecline).toMatchObject({
        versionNumber: 1,
        decision: "declined",
        status: "open",
      });

      const declinedSnapshot = await offerWorkflowSnapshot(f);
      await expect(
        f.t.query(internal.service_inquiries.queries.requireAcceptedServiceOfferVersion, {
          inquiryId,
          listingId,
          offerId: firstProposal.offerId,
          clientId: f.clientId,
          freelancerId: f.freelancerId,
          expectedVersion: 1,
          expectedTerms: OFFER_TERMS,
        }),
      ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(declinedSnapshot);
      await expectPaymentSnapshot(f, paymentBefore);

      vi.setSystemTime(FIXED_TEST_TIME + 2_000);
      const secondProposal = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId,
        sessionToken: f.freelancerToken,
        operationId: "c18-proposal-v2",
        expectedVersion: 1,
        terms: REVISED_OFFER_TERMS,
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(secondProposal).toMatchObject({
        offerId: firstProposal.offerId,
        versionNumber: 2,
        status: "offer_sent",
      });

      vi.setSystemTime(FIXED_TEST_TIME + 3_000);
      const thirdProposal = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId,
        sessionToken: f.freelancerToken,
        operationId: "c18-proposal-v3",
        expectedVersion: 2,
        terms: REPROPOSED_OFFER_TERMS,
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(thirdProposal).toMatchObject({
        offerId: firstProposal.offerId,
        versionNumber: 3,
        status: "offer_sent",
      });

      const beforeStaleDecision = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          inquiryId,
          offerId: firstProposal.offerId,
          sessionToken: f.clientToken,
          operationId: "c18-stale-acceptance-v2",
          expectedVersion: 2,
          decision: "accepted",
        }),
      ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeStaleDecision);
      await expectPaymentSnapshot(f, paymentBefore);

      vi.setSystemTime(FIXED_TEST_TIME + 4_000);
      const acceptance = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        inquiryId,
        offerId: firstProposal.offerId,
        sessionToken: f.clientToken,
        operationId: "c18-decision-v3-accepted",
        expectedVersion: 3,
        decision: "accepted",
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(acceptance).toMatchObject({
        inquiryId,
        offerId: firstProposal.offerId,
        versionNumber: 3,
        decision: "accepted",
        status: "accepted",
      });
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "accepted" });

      const acceptedEligibility = await f.t.query(
        internal.service_inquiries.queries.requireAcceptedServiceOfferVersion,
        {
          inquiryId,
          listingId,
          offerId: firstProposal.offerId,
          clientId: f.clientId,
          freelancerId: f.freelancerId,
          expectedVersion: 3,
          expectedTerms: REPROPOSED_OFFER_TERMS,
        },
      );
      expect(acceptedEligibility).toEqual({
        inquiryId,
        listingId,
        offerId: firstProposal.offerId,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        versionNumber: 3,
        terms: REPROPOSED_OFFER_TERMS,
      });
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeEligibilityRejections = await offerWorkflowSnapshot(f);
      await expect(
        f.t.query(internal.service_inquiries.queries.requireAcceptedServiceOfferVersion, {
          inquiryId,
          listingId,
          offerId: firstProposal.offerId,
          clientId: f.clientId,
          freelancerId: f.freelancerId,
          expectedVersion: 2,
          expectedTerms: REVISED_OFFER_TERMS,
        }),
      ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeEligibilityRejections);
      await expectPaymentSnapshot(f, paymentBefore);

      await expect(
        f.t.query(internal.service_inquiries.queries.requireAcceptedServiceOfferVersion, {
          inquiryId,
          listingId,
          offerId: firstProposal.offerId,
          clientId: f.clientId,
          freelancerId: f.freelancerId,
          expectedVersion: 3,
          expectedTerms: { ...REPROPOSED_OFFER_TERMS, amount: "140.51" },
        }),
      ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeEligibilityRejections);
      await expectPaymentSnapshot(f, paymentBefore);

      await expect(
        f.t.query(internal.service_inquiries.queries.requireAcceptedServiceOfferVersion, {
          inquiryId,
          listingId,
          offerId: firstProposal.offerId,
          clientId: f.freelancerId,
          freelancerId: f.clientId,
          expectedVersion: 3,
          expectedTerms: REPROPOSED_OFFER_TERMS,
        }),
      ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeEligibilityRejections);
      await expectPaymentSnapshot(f, paymentBefore);

      const clientHistory = await f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId,
        sessionToken: f.clientToken,
      });
      const freelancerHistory = await f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId,
        sessionToken: f.freelancerToken,
      });
      expect(freelancerHistory).toStrictEqual(clientHistory);
      expect(clientHistory).toMatchObject({
        status: "accepted",
        offer: {
          offerId: firstProposal.offerId,
          currentVersion: 3,
          acceptedVersion: 3,
          versions: [
            { versionNumber: 1, terms: OFFER_TERMS, decision: { status: "declined" } },
            { versionNumber: 2, terms: REVISED_OFFER_TERMS },
            { versionNumber: 3, terms: REPROPOSED_OFFER_TERMS, decision: { status: "accepted" } },
          ],
        },
      });
      const persistedVersions = await f.t.run((ctx) =>
        ctx.db
          .query("serviceOfferVersions")
          .withIndex("by_offerId_versionNumber", (q) => q.eq("offerId", firstProposal.offerId))
          .collect(),
      );
      expect(persistedVersions).toMatchObject([
        {
          versionNumber: 1,
          terms: OFFER_TERMS,
          proposedByUserId: f.freelancerId,
          proposalOperationId: "c18-proposal-v1",
          decision: {
            status: "declined",
            decidedByUserId: f.clientId,
            operationId: "c18-decision-v1-declined",
          },
        },
        {
          versionNumber: 2,
          terms: REVISED_OFFER_TERMS,
          proposedByUserId: f.freelancerId,
          proposalOperationId: "c18-proposal-v2",
        },
        {
          versionNumber: 3,
          terms: REPROPOSED_OFFER_TERMS,
          proposedByUserId: f.freelancerId,
          proposalOperationId: "c18-proposal-v3",
          decision: {
            status: "accepted",
            decidedByUserId: f.clientId,
            operationId: "c18-decision-v3-accepted",
          },
        },
      ]);
      expect(persistedVersions[1]).not.toHaveProperty("decision");
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeRequestReplay = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_listings.requestServiceListing, {
          sessionToken: f.clientToken,
          listingId,
        }),
      ).resolves.toBe(inquiryId);
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeRequestReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeProposalReplay = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          inquiryId,
          sessionToken: f.freelancerToken,
          operationId: "c18-proposal-v1",
          terms: OFFER_TERMS,
        }),
      ).resolves.toEqual(firstProposal);
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeProposalReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeDeclineReplay = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          inquiryId,
          offerId: firstProposal.offerId,
          sessionToken: f.clientToken,
          operationId: "c18-decision-v1-declined",
          expectedVersion: 1,
          decision: "declined",
        }),
      ).resolves.toEqual(firstDecline);
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeDeclineReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeAcceptanceReplay = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          inquiryId,
          offerId: firstProposal.offerId,
          sessionToken: f.clientToken,
          operationId: "c18-decision-v3-accepted",
          expectedVersion: 3,
          decision: "accepted",
        }),
      ).resolves.toEqual(acceptance);
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeAcceptanceReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeRejectedEdits = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          inquiryId,
          sessionToken: f.freelancerToken,
          operationId: "c18-post-acceptance-proposal",
          expectedVersion: 3,
          terms: { ...REPROPOSED_OFFER_TERMS, amount: "150" },
        }),
      ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeRejectedEdits);
      await expectPaymentSnapshot(f, paymentBefore);

      await expect(
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          inquiryId,
          offerId: firstProposal.offerId,
          sessionToken: f.clientToken,
          operationId: "c18-post-acceptance-decision",
          expectedVersion: 3,
          decision: "declined",
        }),
      ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeRejectedEdits);
      await expectPaymentSnapshot(f, paymentBefore);

      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId,
          sessionToken: f.clientToken,
        }),
      ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeRejectedEdits);
      await expectPaymentSnapshot(f, paymentBefore);
    },
  );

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
    "closes a declined inquiry with history intact for a $clientWalletType client and $freelancerWalletType freelancer",
    async ({ clientWalletType, freelancerWalletType }) => {
      const f = await fixture(clientWalletType, freelancerWalletType);
      const paymentBefore = await paymentSnapshot(f);
      expectFundedPaymentFixture(paymentBefore);
      const { inquiryId, listingId, conversationId } = await openOfferInquiry(f, paymentBefore);

      const messageId = await f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "Please send the proposal here so we can review it.",
        attachmentIds: [],
      });
      await expectPaymentSnapshot(f, paymentBefore);

      const proposal = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId,
        sessionToken: f.freelancerToken,
        operationId: "c18-closed-proposal-v1",
        terms: OFFER_TERMS,
      });
      await expectPaymentSnapshot(f, paymentBefore);

      const decline = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        inquiryId,
        offerId: proposal.offerId,
        sessionToken: f.clientToken,
        operationId: "c18-closed-decision-v1",
        expectedVersion: 1,
        decision: "declined",
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "open" });

      const declinedSnapshot = await offerWorkflowSnapshot(f);
      await expect(
        f.t.query(internal.service_inquiries.queries.requireAcceptedServiceOfferVersion, {
          inquiryId,
          listingId,
          offerId: proposal.offerId,
          clientId: f.clientId,
          freelancerId: f.freelancerId,
          expectedVersion: 1,
          expectedTerms: OFFER_TERMS,
        }),
      ).rejects.toMatchObject({ data: { code: "CONFLICT" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(declinedSnapshot);
      await expectPaymentSnapshot(f, paymentBefore);

      const closeReceipt = await f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId,
        sessionToken: f.freelancerToken,
      });
      await expectPaymentSnapshot(f, paymentBefore);
      expect(closeReceipt).toEqual({ inquiryId, status: "closed" });
      expect(await f.t.run((ctx) => ctx.db.get(conversationId))).toMatchObject({
        status: "locked",
      });

      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        await expect(
          f.t.action(api.service_inquiries.getServiceInquiryOffer, { inquiryId, sessionToken }),
        ).resolves.toMatchObject({
          status: "closed",
          offer: {
            offerId: proposal.offerId,
            currentVersion: 1,
            versions: [{ versionNumber: 1, terms: OFFER_TERMS, decision: { status: "declined" } }],
          },
        });
        await expect(
          f.t.query(api.conversations.getMessagesForConversation, {
            conversationId,
            sessionToken,
          }),
        ).resolves.toEqual([
          expect.objectContaining({
            _id: messageId,
            senderRole: "client",
            senderWallet: f.clientWallet,
            senderWalletType: clientWalletType,
            body: "Please send the proposal here so we can review it.",
          }),
        ]);
      }
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeCloseReplay = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId,
          sessionToken: f.freelancerToken,
        }),
      ).resolves.toEqual(closeReceipt);
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeCloseReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeDeclineReplay = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          inquiryId,
          offerId: proposal.offerId,
          sessionToken: f.clientToken,
          operationId: "c18-closed-decision-v1",
          expectedVersion: 1,
          decision: "declined",
        }),
      ).resolves.toEqual(decline);
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeDeclineReplay);
      await expectPaymentSnapshot(f, paymentBefore);

      const beforeRejectedClosedWrites = await offerWorkflowSnapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          inquiryId,
          sessionToken: f.freelancerToken,
          operationId: "c18-proposal-after-close",
          expectedVersion: 1,
          terms: REVISED_OFFER_TERMS,
        }),
      ).rejects.toMatchObject({ data: { code: "BAD_REQUEST" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeRejectedClosedWrites);
      await expectPaymentSnapshot(f, paymentBefore);

      await expect(
        f.t.mutation(api.conversations.sendMessage, {
          conversationId,
          sessionToken: f.freelancerToken,
          body: "This message cannot be added after closure.",
          attachmentIds: [],
        }),
      ).rejects.toMatchObject({ data: { code: "FORBIDDEN" } });
      expect(await offerWorkflowSnapshot(f)).toStrictEqual(beforeRejectedClosedWrites);
      await expectPaymentSnapshot(f, paymentBefore);
    },
  );
});
