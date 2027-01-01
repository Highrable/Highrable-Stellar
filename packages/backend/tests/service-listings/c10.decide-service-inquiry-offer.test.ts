import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

import type { QueryCtx } from "../../convex/_generated/server";

const clientWallet = wallet("G", "A");
const freelancerWallet = wallet("C", "B");
const outsiderWallet = wallet("G", "C");
const networkPassphrase = Networks.TESTNET;
const stablecoinIssuer = Keypair.random().publicKey();
const stablecoinContractId = new Asset("USDC", stablecoinIssuer).contractId(networkPassphrase);

const terms = {
  scope: "Review the service request flow.",
  deliverables: "Written audit and prioritized fixes.",
  amount: "125.0100000",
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

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const { clientId, freelancerId } = await seedFundedJob(ctx, {
      client: { walletAddress: clientWallet, walletType: "external_wallet", createdAt: 1 },
      freelancer: {
        walletAddress: freelancerWallet,
        walletType: "passkey_smart_account",
        createdAt: 2,
      },
    });
    await ctx.db.patch("users", clientId, { onboardingCompletedAt: FIXED_TEST_TIME });
    const outsiderId = await ctx.db.insert("users", {
      walletAddress: outsiderWallet,
      walletType: "external_wallet",
      createdAt: 3,
    });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Private service offer listing",
      description: "An inquiry listing for the offer decision tests.",
      category: "development",
      status: "published",
      publishedAt: FIXED_TEST_TIME,
      createdAt: FIXED_TEST_TIME,
      updatedAt: FIXED_TEST_TIME,
    });
    return { clientId, freelancerId, outsiderId, listingId };
  });
  const clientToken = await signSession(clientWallet);
  const freelancerToken = await signSession(freelancerWallet);
  const outsiderToken = await signSession(outsiderWallet);
  const inquiryId = await t.mutation(api.service_listings.requestServiceListing, {
    listingId: seeded.listingId,
    sessionToken: clientToken,
  });

  return { t, ...seeded, inquiryId, clientToken, freelancerToken, outsiderToken };
}

async function readSnapshot(ctx: QueryCtx) {
  return {
    listings: await ctx.db.query("serviceListings").collect(),
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    offers: await ctx.db.query("serviceOffers").collect(),
    offerVersions: await ctx.db.query("serviceOfferVersions").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
    ...(await readPaymentSnapshot(ctx)),
  };
}

function configureAssets() {
  vi.stubEnv("NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE", networkPassphrase);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", stablecoinContractId);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_DECIMALS", "7");
}

async function expectError(request: Promise<unknown>, code: string) {
  await expect(request).rejects.toMatchObject({ data: { code } });
}

async function proposeFirst(f: Awaited<ReturnType<typeof fixture>>, inquiryId = f.inquiryId) {
  return f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
    inquiryId,
    sessionToken: f.freelancerToken,
    operationId: `proposal-first-${inquiryId}`,
    terms,
  });
}

function decisionArgs(
  inquiryId: string,
  offerId: string,
  sessionToken: string,
  operationId: string,
  expectedVersion: number,
  decision: "accepted" | "declined",
) {
  return { inquiryId, offerId, sessionToken, operationId, expectedVersion, decision };
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
  configureAssets();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("C10 decide private service inquiry offers", () => {
  it.each(["accepted", "declined"] as const)(
    "stores a client %s decision atomically and exposes it to both participants",
    async (decision) => {
      const f = await fixture();
      const proposal = await proposeFirst(f);
      const conversationId = await f.t.mutation(
        api.conversations.getOrCreateConversationForParent,
        {
          parentType: "service_inquiry",
          parentId: f.inquiryId,
          sessionToken: f.clientToken,
        },
      );
      await f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.clientToken,
        body: "I reviewed the exact offer terms.",
        attachmentIds: [],
      });
      await f.t.run((ctx) =>
        ctx.db.patch(f.listingId, { status: "draft", publishedAt: undefined }),
      );
      const before = await f.t.run(readSnapshot);

      const receipt = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          proposal.offerId,
          f.clientToken,
          `  decision-${decision}-1  `,
          1,
          decision,
        ),
      });

      expect(receipt).toStrictEqual({
        inquiryId: f.inquiryId,
        offerId: proposal.offerId,
        versionNumber: 1,
        decision,
        decidedAt: FIXED_TEST_TIME,
        status: decision === "accepted" ? "accepted" : "open",
      });
      const after = await f.t.run(readSnapshot);
      expect(after.inquiries).toStrictEqual(
        before.inquiries.map((inquiry) =>
          inquiry._id === f.inquiryId ? { ...inquiry, status: receipt.status } : inquiry,
        ),
      );
      expect(after.offers).toStrictEqual(
        before.offers.map((offer) =>
          offer._id === proposal.offerId && decision === "accepted"
            ? { ...offer, acceptedVersion: 1 }
            : offer,
        ),
      );
      expect(after.offerVersions).toStrictEqual(
        before.offerVersions.map((version) =>
          version.offerId === proposal.offerId && version.versionNumber === 1
            ? {
                ...version,
                decision: {
                  status: decision,
                  decidedByUserId: f.clientId,
                  decidedAt: FIXED_TEST_TIME,
                  operationId: `decision-${decision}-1`,
                },
              }
            : version,
        ),
      );
      expect(after.conversations).toStrictEqual(before.conversations);
      expect(after.participants).toStrictEqual(before.participants);
      expect(after.messages).toStrictEqual(before.messages);
      expect(after.reads).toStrictEqual(before.reads);
      expect(after.escrows).toStrictEqual(before.escrows);
      expect(after.transactions).toStrictEqual(before.transactions);

      const read = {
        status: receipt.status,
        offer: {
          offerId: proposal.offerId,
          currentVersion: 1,
          ...(decision === "accepted" ? { acceptedVersion: 1 } : {}),
          versions: [
            {
              versionNumber: 1,
              terms: { ...terms, amount: "125.01" },
              proposedByUserId: f.freelancerId,
              proposedAt: FIXED_TEST_TIME,
              decision: {
                status: decision,
                decidedByUserId: f.clientId,
                decidedAt: FIXED_TEST_TIME,
              },
            },
          ],
        },
      };
      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        await expect(
          f.t.action(api.service_inquiries.getServiceInquiryOffer, {
            inquiryId: f.inquiryId,
            sessionToken,
          }),
        ).resolves.toStrictEqual(read);
      }
    },
  );

  it("allows a new proposal after decline and preserves the declined version", async () => {
    const f = await fixture();
    const first = await proposeFirst(f);
    await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      ...decisionArgs(
        f.inquiryId,
        first.offerId,
        f.clientToken,
        " decision-decline-1 ",
        1,
        "declined",
      ),
    });
    const before = await f.t.run(readSnapshot);

    const second = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      inquiryId: f.inquiryId,
      sessionToken: f.freelancerToken,
      operationId: "proposal-after-decline-2",
      expectedVersion: 1,
      terms: revisedTerms,
    });

    expect(second).toMatchObject({
      offerId: first.offerId,
      versionNumber: 2,
      status: "offer_sent",
    });
    const after = await f.t.run(readSnapshot);
    expect(after.offerVersions.find((version) => version.versionNumber === 1)).toStrictEqual(
      before.offerVersions.find((version) => version.versionNumber === 1),
    );
    expect(after.offers[0]).toMatchObject({ _id: first.offerId, currentVersion: 2 });
    expect(after.inquiries[0]).toMatchObject({ _id: f.inquiryId, status: "offer_sent" });
    expect(after.conversations).toStrictEqual(before.conversations);
    expect(after.participants).toStrictEqual(before.participants);
    expect(after.messages).toStrictEqual(before.messages);
    expect(after.reads).toStrictEqual(before.reads);
    expect(after.escrows).toStrictEqual(before.escrows);
    expect(after.transactions).toStrictEqual(before.transactions);
  });

  it("rejects a stale decision after a freelancer revision without writes", async () => {
    const f = await fixture();
    const first = await proposeFirst(f);
    await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      inquiryId: f.inquiryId,
      sessionToken: f.freelancerToken,
      operationId: "proposal-revision-2",
      expectedVersion: 1,
      terms: revisedTerms,
    });
    const before = await f.t.run(readSnapshot);

    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.clientToken,
          "stale-decision-1",
          1,
          "accepted",
        ),
      }),
      "CONFLICT",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);
  });

  it("replays historical decisions after a newer version without writing", async () => {
    const f = await fixture();
    const first = await proposeFirst(f);
    const original = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      ...decisionArgs(
        f.inquiryId,
        first.offerId,
        f.clientToken,
        "decision-decline-1",
        1,
        "declined",
      ),
    });
    await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      inquiryId: f.inquiryId,
      sessionToken: f.freelancerToken,
      operationId: "proposal-after-decline-2",
      expectedVersion: 1,
      terms: revisedTerms,
    });
    const before = await f.t.run(readSnapshot);

    await expect(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.clientToken,
          " decision-decline-1 ",
          1,
          "declined",
        ),
      }),
    ).resolves.toStrictEqual(original);
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);
  });

  it("replays the original decline after the inquiry is closed", async () => {
    const f = await fixture();
    const first = await proposeFirst(f);
    const original = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      ...decisionArgs(
        f.inquiryId,
        first.offerId,
        f.clientToken,
        "decision-decline-closed",
        1,
        "declined",
      ),
    });
    await f.t.mutation(api.service_inquiries.closeServiceInquiry, {
      inquiryId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    const before = await f.t.run(readSnapshot);

    await expect(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.clientToken,
          "decision-decline-closed",
          1,
          "declined",
        ),
      }),
    ).resolves.toStrictEqual(original);
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);
  });

  it("conflicts when a retry reuses the operation ID with a changed decision or version", async () => {
    const f = await fixture();
    const first = await proposeFirst(f);
    await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      ...decisionArgs(f.inquiryId, first.offerId, f.clientToken, "decision-reused", 1, "declined"),
    });
    const before = await f.t.run(readSnapshot);

    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.clientToken,
          "decision-reused",
          1,
          "accepted",
        ),
      }),
      "CONFLICT",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.clientToken,
          "decision-reused",
          2,
          "declined",
        ),
      }),
      "CONFLICT",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);
  });

  it("rejects invalid versions and blank operation IDs without writes", async () => {
    const f = await fixture();
    const first = await proposeFirst(f);
    const before = await f.t.run(readSnapshot);

    for (const expectedVersion of [0, -1, 1.5]) {
      await expectError(
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          ...decisionArgs(
            f.inquiryId,
            first.offerId,
            f.clientToken,
            `invalid-version-${expectedVersion}`,
            expectedVersion,
            "accepted",
          ),
        }),
        "BAD_REQUEST",
      );
    }
    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(f.inquiryId, first.offerId, f.clientToken, "  ", 1, "accepted"),
      }),
      "BAD_REQUEST",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);
  });

  it("checks signed sessions, stored roles, listings, and offer association before replay", async () => {
    const f = await fixture();
    const first = await proposeFirst(f);
    const clientTwoWallet = wallet("G", "D");
    const clientTwo = await f.t.run((ctx) =>
      ctx.db.insert("users", {
        walletAddress: clientTwoWallet,
        walletType: "external_wallet",
        createdAt: 4,
        onboardingCompletedAt: FIXED_TEST_TIME,
      }),
    );
    const clientTwoToken = await signSession(clientTwoWallet);
    const inquiryTwo = await f.t.mutation(api.service_listings.requestServiceListing, {
      listingId: f.listingId,
      sessionToken: clientTwoToken,
    });
    const second = await proposeFirst(f, inquiryTwo);
    const before = await f.t.run(readSnapshot);

    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          "invalid-token",
          "decision-replay",
          1,
          "accepted",
        ),
      }),
      "FORBIDDEN",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          await signSession(clientWallet, Date.now() - 1),
          "decision-replay",
          1,
          "accepted",
        ),
      }),
      "FORBIDDEN",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.freelancerToken,
          `proposal-first-${f.inquiryId}`,
          1,
          "accepted",
        ),
      }),
      "FORBIDDEN",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.outsiderToken,
          "decision-outsider",
          1,
          "accepted",
        ),
      }),
      "NOT_FOUND",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          second.offerId,
          f.freelancerToken,
          "decision-cross",
          1,
          "accepted",
        ),
      }),
      "NOT_FOUND",
    );
    expect(clientTwo).toBeDefined();
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);

    await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      ...decisionArgs(f.inquiryId, first.offerId, f.clientToken, "decision-replay", 1, "accepted"),
    });
    await f.t.run((ctx) => ctx.db.delete(f.listingId));
    const beforeMissingListing = await f.t.run(readSnapshot);
    await expectError(
      f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decisionArgs(
          f.inquiryId,
          first.offerId,
          f.clientToken,
          "decision-replay",
          1,
          "accepted",
        ),
      }),
      "NOT_FOUND",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(beforeMissingListing);
  });
});
