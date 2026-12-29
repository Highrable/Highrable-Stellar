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
const siblingClientWallet = wallet("G", "D");
const outsiderWallet = wallet("C", "E");

async function fixture(
  walletTypes: {
    client: "external_wallet" | "passkey_smart_account";
    freelancer: "external_wallet" | "passkey_smart_account";
  } = { client: "external_wallet", freelancer: "passkey_smart_account" },
) {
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
    const siblingClientId = await ctx.db.insert("users", {
      walletAddress: siblingClientWallet,
      walletType: "external_wallet",
      createdAt: 3,
    });
    await ctx.db.insert("users", {
      walletAddress: outsiderWallet,
      walletType: "passkey_smart_account",
      createdAt: 4,
    });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Private service offer listing",
      description: "An inquiry listing for the signed offer read tests.",
      category: "development",
      status: "published",
      publishedAt: FIXED_TEST_TIME,
      createdAt: FIXED_TEST_TIME,
      updatedAt: FIXED_TEST_TIME,
    });
    const inquiryId = await ctx.db.insert("serviceInquiries", {
      listingId,
      clientId,
      freelancerId,
      status: "offer_sent",
    });
    const siblingInquiryId = await ctx.db.insert("serviceInquiries", {
      listingId,
      clientId: siblingClientId,
      freelancerId,
      status: "open",
    });
    return {
      clientId,
      freelancerId,
      listingId,
      inquiryId,
      siblingInquiryId,
    };
  });

  return {
    t,
    ...seeded,
    clientToken: await signSession(clientWallet),
    freelancerToken: await signSession(freelancerWallet),
    siblingClientToken: await signSession(siblingClientWallet),
    outsiderToken: await signSession(outsiderWallet),
  };
}

async function readRelatedSnapshot(ctx: QueryCtx) {
  return {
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

async function expectForbidden(request: Promise<unknown>) {
  await expect(request).rejects.toMatchObject({
    data: {
      code: "FORBIDDEN",
      message: "A valid Highrable session is required.",
    },
  });
}

async function seedOffer(f: Awaited<ReturnType<typeof fixture>>) {
  const termsByVersion = {
    1: {
      scope: "Initial scope, retained as proposed.\n",
      deliverables: "Initial written findings.",
      amount: "100.0000000",
      assetContractId: wallet("C", "F"),
      deliveryDeadlineAt: FIXED_TEST_TIME + 5 * 86_400_000,
      reviewWindowSeconds: 86_400,
    },
    2: {
      scope: "Expanded testing scope.",
      deliverables: "Audit report and fixes.",
      amount: "125.0100000",
      assetContractId: wallet("C", "F"),
      deliveryDeadlineAt: FIXED_TEST_TIME + 6 * 86_400_000,
      reviewWindowSeconds: 172_800,
    },
    10: {
      scope: "Audit the request journey.\nKeep this line exactly.  ",
      deliverables: "Written audit and prioritized fixes.\n",
      amount: "150.1200000",
      assetContractId: wallet("C", "F"),
      deliveryDeadlineAt: FIXED_TEST_TIME + 7 * 86_400_000,
      reviewWindowSeconds: 259_200,
    },
  };

  const inserted = await f.t.run(async (ctx) => {
    const offerId = await ctx.db.insert("serviceOffers", {
      inquiryId: f.inquiryId,
      currentVersion: 10,
      acceptedVersion: 10,
    });
    const declined = {
      status: "declined",
      decidedByUserId: f.clientId,
      decidedAt: FIXED_TEST_TIME + 2_000,
      operationId: "decision-private-1",
    } as const;
    const accepted = {
      status: "accepted",
      decidedByUserId: f.clientId,
      decidedAt: FIXED_TEST_TIME + 30_000,
      operationId: "decision-private-10",
    } as const;
    const versionRows = [
      { versionNumber: 10, proposedAt: FIXED_TEST_TIME + 10_000, decision: accepted },
      { versionNumber: 1, proposedAt: FIXED_TEST_TIME + 1_000, decision: declined },
      { versionNumber: 2, proposedAt: FIXED_TEST_TIME + 3_000 },
    ];
    for (const row of versionRows) {
      await ctx.db.insert("serviceOfferVersions", {
        offerId,
        versionNumber: row.versionNumber,
        terms: termsByVersion[row.versionNumber as keyof typeof termsByVersion],
        proposedByUserId: row.versionNumber === 1 ? f.freelancerId : f.clientId,
        proposedAt: row.proposedAt,
        proposalOperationId: `proposal-private-${row.versionNumber}`,
        ...(row.decision ? { decision: row.decision } : {}),
      });
    }
    return { offerId, termsByVersion };
  });
  return inserted;
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C05 signed private service inquiry offer read", () => {
  it.each([
    { client: "external_wallet", freelancer: "passkey_smart_account" },
    { client: "passkey_smart_account", freelancer: "external_wallet" },
  ] as const)(
    "returns the same exact offer history to both participants (client: $client, freelancer: $freelancer)",
    async (walletTypes) => {
      const f = await fixture(walletTypes);
      const seeded = await seedOffer(f);
      const threadId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
        parentType: "service_inquiry",
        parentId: f.inquiryId,
        sessionToken: f.clientToken,
      });
      await f.t.mutation(api.conversations.sendMessage, {
        conversationId: threadId,
        sessionToken: f.clientToken,
        body: "The scope and amount are clear.",
        attachmentIds: [],
      });
      const before = await f.t.run(readRelatedSnapshot);

      const expected = {
        status: "offer_sent",
        offer: {
          offerId: seeded.offerId,
          currentVersion: 10,
          acceptedVersion: 10,
          versions: [
            {
              versionNumber: 1,
              terms: seeded.termsByVersion[1],
              proposedByUserId: f.freelancerId,
              proposedAt: FIXED_TEST_TIME + 1_000,
              decision: {
                status: "declined",
                decidedByUserId: f.clientId,
                decidedAt: FIXED_TEST_TIME + 2_000,
              },
            },
            {
              versionNumber: 2,
              terms: seeded.termsByVersion[2],
              proposedByUserId: f.clientId,
              proposedAt: FIXED_TEST_TIME + 3_000,
            },
            {
              versionNumber: 10,
              terms: seeded.termsByVersion[10],
              proposedByUserId: f.clientId,
              proposedAt: FIXED_TEST_TIME + 10_000,
              decision: {
                status: "accepted",
                decidedByUserId: f.clientId,
                decidedAt: FIXED_TEST_TIME + 30_000,
              },
            },
          ],
        },
      };

      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken: f.clientToken,
        }),
      ).resolves.toStrictEqual(expected);
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken: f.freelancerToken,
        }),
      ).resolves.toStrictEqual(expected);
      expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
    },
  );

  it("returns status with a null offer and preserves participant access after unpublication", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.listingId, { status: "draft", publishedAt: undefined }));
    const before = await f.t.run(readRelatedSnapshot);

    for (const sessionToken of [f.clientToken, f.freelancerToken]) {
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken,
        }),
      ).resolves.toStrictEqual({ status: "offer_sent", offer: null });
    }
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
  });

  it("preserves both participants' access after inquiry closure", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { status: "closed" }));
    const before = await f.t.run(readRelatedSnapshot);

    for (const sessionToken of [f.clientToken, f.freelancerToken]) {
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken,
        }),
      ).resolves.toStrictEqual({ status: "closed", offer: null });
    }
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
  });

  it("returns null for outsiders, sibling inquiry clients, and malformed, missing, or wrong-table IDs", async () => {
    const f = await fixture();
    await seedOffer(f);
    const missingInquiryId = await f.t.run(async (ctx) => {
      const id = await ctx.db.insert("serviceInquiries", {
        listingId: f.listingId,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        status: "open",
      });
      await ctx.db.delete(id);
      return id;
    });
    const before = await f.t.run(readRelatedSnapshot);
    const readAs = (inquiryId: string, sessionToken: string) =>
      f.t.action(api.service_inquiries.getServiceInquiryOffer, { inquiryId, sessionToken });

    await expect(readAs(f.inquiryId, f.outsiderToken)).resolves.toBeNull();
    await expect(readAs(f.inquiryId, f.siblingClientToken)).resolves.toBeNull();
    await expect(readAs("malformed-inquiry-id", f.clientToken)).resolves.toBeNull();
    await expect(readAs(f.listingId, f.clientToken)).resolves.toBeNull();
    await expect(readAs(missingInquiryId, f.clientToken)).resolves.toBeNull();
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);

    await f.t.run((ctx) => ctx.db.delete(f.listingId));
    const beforeMissingListingRead = await f.t.run(readRelatedSnapshot);
    await expect(readAs(f.inquiryId, f.clientToken)).resolves.toBeNull();
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(beforeMissingListingRead);
  });

  it("uses the generic forbidden error for absent, invalid, expired, and unresolvable sessions", async () => {
    const f = await fixture();
    await seedOffer(f);
    const before = await f.t.run(readRelatedSnapshot);
    const sessions = [
      {},
      { sessionToken: "" },
      { sessionToken: "invalid-token" },
      {
        sessionToken: await signSession(
          clientWallet,
          Date.now() + 60_000,
          "another-service-inquiry-offer-secret",
        ),
      },
      { sessionToken: await signSession(clientWallet, Date.now() - 1) },
      { sessionToken: await signSession(wallet("G", "F")) },
    ];

    for (const session of sessions) {
      await expectForbidden(
        f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          ...session,
        }),
      );
    }
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
  });

  it("surfaces a read error when the offer currentVersion has no version row", async () => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      await ctx.db.insert("serviceOffers", { inquiryId: f.inquiryId, currentVersion: 7 });
    });

    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
      }),
    ).rejects.toThrow("The current service offer version is missing.");
  });

  it("validates arguments and rejects unexpected keys", async () => {
    const f = await fixture();
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
        extra: true,
      } as never),
    ).rejects.toThrow();
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: 123,
        sessionToken: f.clientToken,
      } as never),
    ).rejects.toThrow();
  });
});
