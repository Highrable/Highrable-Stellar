import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { QueryCtx } from "../../convex/_generated/server";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const clientWallet = wallet("G", "A");
const freelancerWallet = wallet("C", "B");
const terms = {
  scope: "Audit the service request flow.\nDocument accessibility gaps.",
  deliverables: "Written audit and prioritized fixes.",
  amount: "125.0100000",
  assetContractId: wallet("C", "D"),
  deliveryDeadlineAt: FIXED_TEST_TIME + 7 * 86_400_000,
  reviewWindowSeconds: 172_800,
};

async function fixture() {
  const t = convexTest(schema, modules);
  const { clientId, freelancerId, listingId } = await t.run(async (ctx) => {
    const { clientId, freelancerId } = await seedFundedJob(ctx, {
      client: { walletAddress: clientWallet, walletType: "external_wallet", createdAt: 1 },
      freelancer: {
        walletAddress: freelancerWallet,
        walletType: "passkey_smart_account",
        createdAt: 2,
      },
    });
    await ctx.db.patch("users", clientId, { onboardingCompletedAt: FIXED_TEST_TIME });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Accessibility audit",
      description: "A plain-text audit of a service request flow.",
      category: "design",
      status: "published",
      publishedAt: FIXED_TEST_TIME,
      createdAt: FIXED_TEST_TIME,
      updatedAt: FIXED_TEST_TIME,
    });
    return { clientId, freelancerId, listingId };
  });
  const clientToken = await signSession(clientWallet);
  const inquiryId = await t.mutation(api.service_listings.requestServiceListing, {
    listingId,
    sessionToken: clientToken,
  });
  const proposal = {
    terms,
    proposedByUserId: freelancerId,
    proposedAt: FIXED_TEST_TIME + 1_000,
    proposalOperationId: "proposal-1",
  };
  return { t, clientId, freelancerId, listingId, inquiryId, clientToken, proposal };
}

async function readRelatedSnapshot(ctx: QueryCtx) {
  return {
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    participants: await ctx.db.query("conversationParticipants").collect(),
    messages: await ctx.db.query("messages").collect(),
    reads: await ctx.db.query("conversationReads").collect(),
    ...(await readPaymentSnapshot(ctx)),
  };
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C01 service offer storage", () => {
  it("reads an inquiry's offer and exact version history without changing inquiry, chat, or payment records", async () => {
    const { t, inquiryId, listingId, clientId, freelancerId, clientToken, proposal } =
      await fixture();
    const thread = await t.query(api.conversations.getConversationByParent, {
      parentType: "service_inquiry",
      parentId: inquiryId,
      sessionToken: clientToken,
    });
    if (!thread) throw new Error("The request should provision a private inquiry thread.");
    const messageId = await t.mutation(api.conversations.sendMessage, {
      conversationId: thread._id,
      sessionToken: clientToken,
      body: "Can we discuss the scope of the audit?",
      attachmentIds: [],
    });
    await t.mutation(api.conversations.markConversationRead, {
      conversationId: thread._id,
      lastReadMessageId: messageId,
      sessionToken: await signSession(freelancerWallet),
    });
    const siblingInquiryId = await t.run(async (ctx) => {
      const siblingClientId = await ctx.db.insert("users", {
        walletAddress: wallet("G", "E"),
        createdAt: FIXED_TEST_TIME,
      });
      return ctx.db.insert("serviceInquiries", {
        listingId,
        clientId: siblingClientId,
        freelancerId,
        status: "open",
      });
    });
    const before = await t.run(readRelatedSnapshot);
    expect(before.escrows).toHaveLength(1);
    expect(before.transactions).toHaveLength(1);
    const findOffer = (ctx: QueryCtx) =>
      ctx.db
        .query("serviceOffers")
        .withIndex("by_inquiryId", (q) => q.eq("inquiryId", inquiryId))
        .unique();
    expect(await t.run(findOffer)).toBeNull();

    const offer = { inquiryId, currentVersion: 10, acceptedVersion: 10 };
    const declinedDecision = {
      status: "declined",
      decidedByUserId: clientId,
      decidedAt: FIXED_TEST_TIME + 1_500,
      operationId: "decline-1",
    } as const;
    const decision = {
      status: "accepted",
      decidedByUserId: clientId,
      decidedAt: FIXED_TEST_TIME + 20_000,
      operationId: "accept-10",
    } as const;
    const acceptedProposal = {
      ...proposal,
      terms: { ...terms, amount: "150.1200000" },
      proposedAt: FIXED_TEST_TIME + 10_000,
      proposalOperationId: "proposal-10",
    };

    const { offerId, acceptedId } = await t.run(async (ctx) => {
      const siblingOfferId = await ctx.db.insert("serviceOffers", {
        inquiryId: siblingInquiryId,
        currentVersion: 1,
      });
      await ctx.db.insert("serviceOfferVersions", {
        ...proposal,
        offerId: siblingOfferId,
        versionNumber: 1,
      });
      const offerId = await ctx.db.insert("serviceOffers", offer);
      const acceptedId = await ctx.db.insert("serviceOfferVersions", {
        ...acceptedProposal,
        offerId,
        versionNumber: 10,
        decision,
      });
      for (let versionNumber = 1; versionNumber < 10; versionNumber++) {
        await ctx.db.insert("serviceOfferVersions", {
          ...proposal,
          offerId,
          versionNumber,
          proposedAt: FIXED_TEST_TIME + versionNumber * 1_000,
          proposalOperationId: `proposal-${versionNumber}`,
          ...(versionNumber === 1 ? { decision: declinedDecision } : {}),
        });
      }
      return { offerId, acceptedId };
    });
    expect(await t.run(readRelatedSnapshot)).toStrictEqual(before);
    expect(await t.run(findOffer)).toStrictEqual({
      ...offer,
      _id: offerId,
      _creationTime: expect.any(Number),
    });
    const history = await t.run((ctx) =>
      ctx.db
        .query("serviceOfferVersions")
        .withIndex("by_offerId_versionNumber", (q) => q.eq("offerId", offerId))
        .collect(),
    );
    expect(history.map((version) => version.offerId)).toStrictEqual(Array(10).fill(offerId));
    expect(history.map((version) => version.versionNumber)).toStrictEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(history[0]?.terms).toStrictEqual(terms);
    expect(history[0]?.decision).toStrictEqual(declinedDecision);
    expect(history[1]?.decision).toBeUndefined();

    const accepted = await t.run((ctx) =>
      ctx.db
        .query("serviceOfferVersions")
        .withIndex("by_offerId_versionNumber", (q) =>
          q.eq("offerId", offerId).eq("versionNumber", offer.acceptedVersion),
        )
        .unique(),
    );
    expect(accepted).toStrictEqual({
      ...acceptedProposal,
      _id: acceptedId,
      _creationTime: expect.any(Number),
      offerId,
      versionNumber: 10,
      decision,
    });
    expect(await t.run(readRelatedSnapshot)).toStrictEqual(before);
  });

  it("rejects IDs from the wrong parent table", async () => {
    const { t, listingId, inquiryId, proposal } = await fixture();
    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceOffers", {
          // @ts-expect-error Exercise the runtime validator with a listing ID.
          inquiryId: listingId,
          currentVersion: 1,
        }),
      ),
    ).rejects.toThrow('Expected ID for table "serviceInquiries"');
    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceOfferVersions", {
          ...proposal,
          // @ts-expect-error Exercise the runtime validator with an inquiry ID.
          offerId: inquiryId,
          versionNumber: 1,
        }),
      ),
    ).rejects.toThrow('Expected ID for table "serviceOffers"');
  });

  it("rejects invalid decision statuses and incomplete decision metadata", async () => {
    const { t, inquiryId, clientId, proposal } = await fixture();
    const offerId = await t.run((ctx) =>
      ctx.db.insert("serviceOffers", { inquiryId, currentVersion: 1 }),
    );
    const version = { ...proposal, offerId, versionNumber: 1 };
    const metadata = { decidedByUserId: clientId, decidedAt: FIXED_TEST_TIME + 2_000 };
    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceOfferVersions", {
          ...version,
          decision: {
            ...metadata,
            // @ts-expect-error Exercise the runtime validator with an invalid decision status.
            status: "pending",
            operationId: "decision-1",
          },
        }),
      ),
    ).rejects.toThrow(/Validator error/);
    await expect(
      t.run((ctx) =>
        ctx.db.insert("serviceOfferVersions", {
          ...version,
          // @ts-expect-error Exercise the runtime validator with a missing operation ID.
          decision: { ...metadata, status: "declined" },
        }),
      ),
    ).rejects.toThrow("Missing required field `operationId`");
    expect(await t.run((ctx) => ctx.db.query("serviceOfferVersions").collect())).toStrictEqual([]);
  });
});
