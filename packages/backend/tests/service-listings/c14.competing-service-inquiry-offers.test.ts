import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const clientWallet = wallet("G", "A");
const freelancerWallet = wallet("C", "B");
const networkPassphrase = Networks.TESTNET;
const stablecoinIssuer = Keypair.random().publicKey();
const stablecoinContractId = new Asset("USDC", stablecoinIssuer).contractId(networkPassphrase);

const terms = {
  scope: "Review the service request flow.",
  deliverables: "Written audit and prioritized fixes.",
  amount: "125.01",
  assetContractId: stablecoinContractId,
  deliveryDeadlineAt: FIXED_TEST_TIME + 7 * 86_400_000,
  reviewWindowSeconds: 172_800,
};

const revisedTerms = {
  ...terms,
  scope: "Review the service request and offer flows.",
  deliverables: "Written audit, prioritized fixes, and a handoff call.",
  amount: "130.25",
};

const declinedProposalTerms = {
  ...terms,
  scope: "Review the declined service request.",
  amount: "135",
};

type TWalletType = "external_wallet" | "passkey_smart_account";
type TWalletTypes = { client: TWalletType; freelancer: TWalletType };
type TFixture = Awaited<ReturnType<typeof createFixture>>;
type TOperation = { label: string; run: () => Promise<unknown> };
type TCompetition = {
  winner: string;
  receipt: unknown;
  loser: string;
  loserCode: string;
};

const walletConfigurations: Array<{ name: string; types: TWalletTypes }> = [
  {
    name: "external-wallet client and passkey freelancer",
    types: { client: "external_wallet", freelancer: "passkey_smart_account" },
  },
  {
    name: "passkey client and external-wallet freelancer",
    types: { client: "passkey_smart_account", freelancer: "external_wallet" },
  },
];

async function createFixture(walletTypes: TWalletTypes) {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const { clientId, freelancerId } = await seedFundedJob(ctx, {
      client: { walletAddress: clientWallet, walletType: walletTypes.client, createdAt: 1 },
      freelancer: {
        walletAddress: freelancerWallet,
        walletType: walletTypes.freelancer,
        createdAt: 2,
      },
    });
    await ctx.db.patch("users", clientId, { onboardingCompletedAt: FIXED_TEST_TIME });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Private service offer listing",
      description: "A published listing used for competing offer tests.",
      category: "development",
      status: "published",
      publishedAt: FIXED_TEST_TIME,
      createdAt: FIXED_TEST_TIME,
      updatedAt: FIXED_TEST_TIME,
    });
    return { clientId, freelancerId, listingId };
  });

  const clientToken = await signSession(clientWallet);
  const freelancerToken = await signSession(freelancerWallet);
  const inquiryId = await t.mutation(api.service_listings.requestServiceListing, {
    listingId: seeded.listingId,
    sessionToken: clientToken,
  });
  const conversationId = await t.mutation(api.conversations.getOrCreateConversationForParent, {
    parentType: "service_inquiry",
    parentId: inquiryId,
    sessionToken: clientToken,
  });
  const messageId = await t.mutation(api.conversations.sendMessage, {
    conversationId,
    sessionToken: clientToken,
    body: "Existing discussion content remains unchanged during offer decisions.",
    attachmentIds: [],
  });
  await t.mutation(api.conversations.markConversationRead, {
    conversationId,
    sessionToken: clientToken,
    lastReadMessageId: messageId,
  });

  return {
    t,
    ...seeded,
    inquiryId,
    conversationId,
    clientToken,
    freelancerToken,
  };
}

async function snapshot(f: TFixture) {
  return await f.t.run(async (ctx) => ({
    listings: await ctx.db.query("serviceListings").collect(),
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    offers: await ctx.db.query("serviceOffers").collect(),
    offerVersions: await ctx.db.query("serviceOfferVersions").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
    ...(await readPaymentSnapshot(ctx)),
  }));
}

function configureAssets() {
  vi.stubEnv("NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE", networkPassphrase);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", stablecoinContractId);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_DECIMALS", "7");
}

function proposal(
  f: TFixture,
  operationId: string,
  proposalTerms = terms,
  expectedVersion?: number,
): TOperation {
  return {
    label: operationId,
    run: () =>
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.freelancerToken,
        operationId,
        terms: proposalTerms,
        ...(expectedVersion === undefined ? {} : { expectedVersion }),
      }),
  };
}

function decision(
  f: TFixture,
  offerId: string,
  operationId: string,
  value: "accepted" | "declined",
  expectedVersion: number,
): TOperation {
  return {
    label: operationId,
    run: () =>
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        offerId,
        sessionToken: f.clientToken,
        operationId,
        expectedVersion,
        decision: value,
      }),
  };
}

function close(f: TFixture): TOperation {
  return {
    label: "close-inquiry",
    run: () =>
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
      }),
  };
}

async function compete(
  left: TOperation,
  right: TOperation,
  order: "left-first" | "right-first",
  loserCode: string | ((winner: string) => string),
): Promise<TCompetition> {
  const operations = order === "left-first" ? [left, right] : [right, left];
  const results = await Promise.allSettled(operations.map(({ run }) => run()));
  const fulfilledIndex = results.findIndex((result) => result.status === "fulfilled");
  const rejectedIndex = results.findIndex((result) => result.status === "rejected");

  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);

  const winner = operations[fulfilledIndex];
  const winnerResult = results[fulfilledIndex];
  const loser = operations[rejectedIndex];
  const loserResult = results[rejectedIndex];
  if (
    !winner ||
    winnerResult?.status !== "fulfilled" ||
    !loser ||
    loserResult?.status !== "rejected"
  ) {
    throw new Error("Expected exactly one successful offer operation.");
  }

  const expectedLoserCode = typeof loserCode === "string" ? loserCode : loserCode(winner.label);
  expect(loserResult.reason).toMatchObject({ data: { code: expectedLoserCode } });
  return {
    winner: winner.label,
    receipt: winnerResult.value,
    loser: loser.label,
    loserCode: expectedLoserCode,
  };
}

async function expectReplay(
  f: TFixture,
  winner: TOperation,
  loser: TOperation,
  expected: TCompetition,
) {
  const beforeReplay = await snapshot(f);
  vi.setSystemTime(FIXED_TEST_TIME + 1_000);
  await expect(winner.run()).resolves.toStrictEqual(expected.receipt);
  expect(await snapshot(f)).toStrictEqual(beforeReplay);
  await expect(loser.run()).rejects.toMatchObject({ data: { code: expected.loserCode } });
  expect(await snapshot(f)).toStrictEqual(beforeReplay);
}

async function expectConversationUnchanged(
  f: TFixture,
  before: Awaited<ReturnType<typeof snapshot>>,
) {
  const after = await snapshot(f);
  expect(after.conversations).toStrictEqual(before.conversations);
  expect(after.participants).toStrictEqual(before.participants);
  expect(after.messages).toStrictEqual(before.messages);
  expect(after.reads).toStrictEqual(before.reads);
  expect(after.escrows).toStrictEqual(before.escrows);
  expect(after.transactions).toStrictEqual(before.transactions);
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
  configureAssets();
});

describe("C14 competing service inquiry offer writes", () => {
  for (const walletConfiguration of walletConfigurations) {
    describe(walletConfiguration.name, () => {
      it.each(["left-first", "right-first"] as const)(
        "keeps only the winning first proposal when calls start %s",
        async (order) => {
          const f = await createFixture(walletConfiguration.types);
          const before = await snapshot(f);
          const first = proposal(f, "first-proposal-a", terms);
          const second = proposal(f, "first-proposal-b", revisedTerms);
          const result = await compete(first, second, order, "CONFLICT");
          const winningOperation = result.winner === first.label ? first : second;
          const winningTerms = result.winner === first.label ? terms : revisedTerms;
          const after = await snapshot(f);

          expect(result.receipt).toMatchObject({
            inquiryId: f.inquiryId,
            versionNumber: 1,
            status: "offer_sent",
          });
          expect(after.inquiries).toEqual([
            expect.objectContaining({ _id: f.inquiryId, status: "offer_sent" }),
          ]);
          expect(after.offers).toEqual([
            expect.objectContaining({ inquiryId: f.inquiryId, currentVersion: 1 }),
          ]);
          expect(after.offerVersions).toEqual([
            expect.objectContaining({
              offerId: after.offers[0]?._id,
              versionNumber: 1,
              terms: winningTerms,
              proposedByUserId: f.freelancerId,
              proposedAt: FIXED_TEST_TIME,
              proposalOperationId: winningOperation.label,
            }),
          ]);
          expect(after.listings).toStrictEqual(before.listings);
          await expectConversationUnchanged(f, before);
          await expectReplay(
            f,
            winningOperation,
            result.loser === first.label ? first : second,
            result,
          );
        },
      );

      it.each(["left-first", "right-first"] as const)(
        "serializes a revision against acceptance when calls start %s",
        async (order) => {
          const f = await createFixture(walletConfiguration.types);
          const firstReceipt = await f.t.mutation(
            api.service_inquiries.proposeServiceInquiryOffer,
            {
              inquiryId: f.inquiryId,
              sessionToken: f.freelancerToken,
              operationId: "revision-race-initial",
              terms,
            },
          );
          const before = await snapshot(f);
          const revision = proposal(f, "revision-race-revision", revisedTerms, 1);
          const acceptance = decision(
            f,
            firstReceipt.offerId,
            "revision-race-accept",
            "accepted",
            1,
          );
          const result = await compete(revision, acceptance, order, (winner) =>
            winner === revision.label ? "CONFLICT" : "BAD_REQUEST",
          );
          const after = await snapshot(f);

          if (result.winner === revision.label) {
            expect(result.receipt).toMatchObject({ versionNumber: 2, status: "offer_sent" });
            expect(after.inquiries[0]).toMatchObject({ status: "offer_sent" });
            expect(after.offers[0]).toMatchObject({ _id: firstReceipt.offerId, currentVersion: 2 });
            expect(after.offerVersions).toEqual([
              expect.objectContaining({ versionNumber: 1, terms }),
              expect.objectContaining({
                versionNumber: 2,
                terms: revisedTerms,
                proposedByUserId: f.freelancerId,
                proposalOperationId: revision.label,
              }),
            ]);
            expect(after.offerVersions[0]).not.toHaveProperty("decision");
          } else {
            expect(result.receipt).toMatchObject({
              versionNumber: 1,
              decision: "accepted",
              status: "accepted",
            });
            expect(after.inquiries[0]).toMatchObject({ status: "accepted" });
            expect(after.offers[0]).toMatchObject({
              _id: firstReceipt.offerId,
              currentVersion: 1,
              acceptedVersion: 1,
            });
            expect(after.offerVersions).toEqual([
              expect.objectContaining({
                versionNumber: 1,
                terms,
                decision: {
                  status: "accepted",
                  decidedByUserId: f.clientId,
                  decidedAt: FIXED_TEST_TIME,
                  operationId: acceptance.label,
                },
              }),
            ]);
          }

          expect(after.listings).toStrictEqual(before.listings);
          await expectConversationUnchanged(f, before);
          await expectReplay(
            f,
            result.winner === revision.label ? revision : acceptance,
            result.loser === revision.label ? revision : acceptance,
            result,
          );
        },
      );

      it.each(["left-first", "right-first"] as const)(
        "allows only one decision when acceptance competes with decline, calls start %s",
        async (order) => {
          const f = await createFixture(walletConfiguration.types);
          const firstReceipt = await f.t.mutation(
            api.service_inquiries.proposeServiceInquiryOffer,
            {
              inquiryId: f.inquiryId,
              sessionToken: f.freelancerToken,
              operationId: "decision-race-initial",
              terms,
            },
          );
          const before = await snapshot(f);
          const acceptance = decision(
            f,
            firstReceipt.offerId,
            "decision-race-accept",
            "accepted",
            1,
          );
          const decline = decision(f, firstReceipt.offerId, "decision-race-decline", "declined", 1);
          const result = await compete(acceptance, decline, order, "BAD_REQUEST");
          const after = await snapshot(f);
          const wonAcceptance = result.winner === acceptance.label;
          const winnerDecision = wonAcceptance ? "accepted" : "declined";

          expect(result.receipt).toMatchObject({
            inquiryId: f.inquiryId,
            offerId: firstReceipt.offerId,
            versionNumber: 1,
            decision: winnerDecision,
            status: wonAcceptance ? "accepted" : "open",
          });
          expect(after.inquiries[0]).toMatchObject({ status: wonAcceptance ? "accepted" : "open" });
          expect(after.offers[0]).toMatchObject({ _id: firstReceipt.offerId, currentVersion: 1 });
          if (wonAcceptance) {
            expect(after.offers[0]).toHaveProperty("acceptedVersion", 1);
          } else {
            expect(after.offers[0]).not.toHaveProperty("acceptedVersion");
          }
          expect(after.offerVersions).toEqual([
            expect.objectContaining({
              versionNumber: 1,
              terms,
              decision: {
                status: winnerDecision,
                decidedByUserId: f.clientId,
                decidedAt: FIXED_TEST_TIME,
                operationId: result.winner,
              },
            }),
          ]);
          expect(after.listings).toStrictEqual(before.listings);
          await expectConversationUnchanged(f, before);
          await expectReplay(
            f,
            wonAcceptance ? acceptance : decline,
            wonAcceptance ? decline : acceptance,
            result,
          );
        },
      );

      for (const startingState of ["open", "declined"] as const) {
        it.each(["left-first", "right-first"] as const)(
          `keeps proposal and close consistent from a ${startingState} inquiry when calls start %s`,
          async (order) => {
            const f = await createFixture(walletConfiguration.types);
            let currentVersion: number | undefined;
            if (startingState === "declined") {
              const initial = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
                inquiryId: f.inquiryId,
                sessionToken: f.freelancerToken,
                operationId: "close-race-initial",
                terms,
              });
              await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
                inquiryId: f.inquiryId,
                offerId: initial.offerId,
                sessionToken: f.clientToken,
                operationId: "close-race-decline",
                expectedVersion: 1,
                decision: "declined",
              });
              currentVersion = 1;
            }

            const before = await snapshot(f);
            const proposalOperation = proposal(
              f,
              `close-race-proposal-${startingState}`,
              declinedProposalTerms,
              currentVersion,
            );
            const closeOperation = close(f);
            const result = await compete(proposalOperation, closeOperation, order, "BAD_REQUEST");
            const after = await snapshot(f);

            expect(after.listings).toStrictEqual(before.listings);
            expect(after.participants).toStrictEqual(before.participants);
            expect(after.messages).toStrictEqual(before.messages);
            expect(after.reads).toStrictEqual(before.reads);
            expect(after.escrows).toStrictEqual(before.escrows);
            expect(after.transactions).toStrictEqual(before.transactions);

            if (result.winner === proposalOperation.label) {
              expect(result.receipt).toMatchObject({ status: "offer_sent" });
              expect(after.inquiries[0]).toMatchObject({ status: "offer_sent" });
              expect(after.conversations[0]).toMatchObject({
                _id: f.conversationId,
                status: "active",
              });
              expect(after.offers).toHaveLength(1);
              expect(after.offers[0]).toMatchObject({
                inquiryId: f.inquiryId,
                currentVersion: startingState === "open" ? 1 : 2,
              });
              expect(after.offerVersions).toHaveLength(startingState === "open" ? 1 : 2);
              expect(after.offerVersions.at(-1)).toMatchObject({
                versionNumber: startingState === "open" ? 1 : 2,
                terms: declinedProposalTerms,
                proposedByUserId: f.freelancerId,
                proposalOperationId: proposalOperation.label,
              });
              expect(after.offerVersions.at(-1)).not.toHaveProperty("decision");
            } else {
              expect(result.receipt).toEqual({ inquiryId: f.inquiryId, status: "closed" });
              expect(after.inquiries[0]).toMatchObject({ status: "closed" });
              expect(after.conversations[0]).toMatchObject({
                _id: f.conversationId,
                status: "locked",
              });
              expect(after.offers).toHaveLength(before.offers.length);
              expect(after.offerVersions).toStrictEqual(before.offerVersions);
            }

            const winningOperation =
              result.winner === proposalOperation.label ? proposalOperation : closeOperation;
            const losingOperation =
              result.loser === proposalOperation.label ? proposalOperation : closeOperation;
            await expectReplay(f, winningOperation, losingOperation, result);
          },
        );
      }
    });
  }
});
