import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { QueryCtx } from "../../convex/_generated/server";
import type { FunctionArgs } from "convex/server";

import { api, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const guard = internal.service_inquiries.queries.requireAcceptedServiceOfferVersion;
type GuardArgs = FunctionArgs<typeof guard>;

const clientWallet = wallet("G", "A");
const freelancerWallet = wallet("C", "B");
const stablecoinContractId = new Asset("USDC", Keypair.random().publicKey()).contractId(
  Networks.TESTNET,
);
const initialTerms = {
  scope: "Review the inquiry flow.",
  deliverables: "Written audit.",
  amount: "125.01",
  assetContractId: stablecoinContractId,
  deliveryDeadlineAt: FIXED_TEST_TIME + 86_400_000,
  reviewWindowSeconds: 172_800,
};
const acceptedTerms = {
  ...initialTerms,
  scope: "Review the inquiry and offer flows.",
  deliverables: "Written audit and handoff call.",
  amount: "9007199254740993.25",
};

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
  vi.stubEnv("NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE", Networks.TESTNET);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", stablecoinContractId);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_DECIMALS", "7");
});

async function fixture(decision: "pending" | "accepted" | "declined" = "accepted") {
  const t = convexTest(schema, modules);
  const { clientId, freelancerId, otherUserId, listingId, otherListingId } = await t.run(
    async (ctx) => {
      const { clientId, freelancerId } = await seedFundedJob(ctx, {
        client: { walletAddress: clientWallet, walletType: "external_wallet", createdAt: 1 },
        freelancer: {
          walletAddress: freelancerWallet,
          walletType: "passkey_smart_account",
          createdAt: 2,
        },
      });
      await ctx.db.patch(clientId, { onboardingCompletedAt: FIXED_TEST_TIME });
      const otherUserId = await ctx.db.insert("users", {
        walletAddress: wallet("G", "C"),
        walletType: "external_wallet",
        createdAt: 3,
      });
      const listing = {
        ownerId: freelancerId,
        title: "Private inquiry audit",
        description: "A listing for a private audit of the inquiry and offer flows.",
        category: "development",
        status: "published",
        publishedAt: FIXED_TEST_TIME,
        createdAt: FIXED_TEST_TIME,
        updatedAt: FIXED_TEST_TIME,
      } as const;
      const listingId = await ctx.db.insert("serviceListings", listing);
      const otherListingId = await ctx.db.insert("serviceListings", {
        ...listing,
        title: "Another private audit",
      });
      return { clientId, freelancerId, otherUserId, listingId, otherListingId };
    },
  );
  const clientToken = await signSession(clientWallet);
  const freelancerToken = await signSession(freelancerWallet);
  const inquiryId = await t.mutation(api.service_listings.requestServiceListing, {
    listingId,
    sessionToken: clientToken,
  });
  await t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
    inquiryId,
    sessionToken: freelancerToken,
    operationId: "first-proposal",
    terms: initialTerms,
  });
  const revision = await t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
    inquiryId,
    sessionToken: freelancerToken,
    operationId: "revised-proposal",
    expectedVersion: 1,
    terms: {
      ...acceptedTerms,
      scope: ` ${acceptedTerms.scope} `,
      amount: "09007199254740993.2500000",
    },
  });
  if (decision !== "pending") {
    await t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      inquiryId,
      offerId: revision.offerId,
      sessionToken: clientToken,
      operationId: "client-decision",
      expectedVersion: 2,
      decision,
    });
  }

  const args: GuardArgs = {
    inquiryId,
    listingId,
    offerId: revision.offerId,
    clientId,
    freelancerId,
    expectedVersion: 2,
    expectedTerms: acceptedTerms,
  };
  return { t, args, freelancerToken, otherUserId, otherListingId };
}

async function readSnapshot(ctx: QueryCtx) {
  return {
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    offers: await ctx.db.query("serviceOffers").collect(),
    versions: await ctx.db.query("serviceOfferVersions").collect(),
    ...(await readPaymentSnapshot(ctx)),
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function expectRejection(f: Fixture, code: string, overrides: Partial<GuardArgs> = {}) {
  const before = await f.t.run(readSnapshot);
  await expect(f.t.query(guard, { ...f.args, ...overrides })).rejects.toMatchObject({
    data: { code },
  });
  expect(await f.t.run(readSnapshot)).toStrictEqual(before);
}

describe("C15 require the accepted service offer version", () => {
  it.each(["published", "unpublished"] as const)(
    "returns the exact stored revision on repeated reads for a %s listing",
    async (publication) => {
      const f = await fixture();
      const { expectedVersion, expectedTerms, ...ids } = f.args;
      if (publication === "unpublished") {
        await f.t.mutation(api.service_listings.unpublishOwnedServiceListing, {
          listingId: ids.listingId,
          sessionToken: f.freelancerToken,
        });
        vi.setSystemTime(acceptedTerms.deliveryDeadlineAt + 1);
        vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", undefined);
      }

      const before = await f.t.run(readSnapshot);
      expect(before.escrows).toHaveLength(1);
      expect(before.transactions).toHaveLength(1);
      const version = before.versions.find((row) => row.versionNumber === expectedVersion);
      expect(version?.terms).toStrictEqual(expectedTerms);
      const result = { ...ids, versionNumber: version?.versionNumber, terms: version?.terms };

      await expect(f.t.query(guard, f.args)).resolves.toStrictEqual(result);
      expect(await f.t.run(readSnapshot)).toStrictEqual(before);
      await expect(f.t.query(guard, f.args)).resolves.toStrictEqual(result);
      expect(await f.t.run(readSnapshot)).toStrictEqual(before);
    },
  );

  it.each(["pending", "declined"] as const)("rejects a %s offer", async (decision) => {
    await expectRejection(await fixture(decision), "CONFLICT");
  });

  it("rejects a closed inquiry even if the offer records show acceptance", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.args.inquiryId, { status: "closed" }));
    await expectRejection(f, "CONFLICT");
  });

  it("rejects a stale version even with the exact matching historical terms", async () => {
    await expectRejection(await fixture(), "CONFLICT", {
      expectedVersion: 1,
      expectedTerms: initialTerms,
    });
  });

  it.each([0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity])(
    "rejects an invalid expected version of %s",
    async (expectedVersion) => {
      await expectRejection(await fixture(), "BAD_REQUEST", { expectedVersion });
    },
  );

  it.each(["inquiryId", "listingId", "offerId", "clientId", "freelancerId"] as const)(
    "rejects a missing stored %s",
    async (field) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.delete(f.args[field]));
      await expectRejection(f, "NOT_FOUND");
    },
  );

  it("rejects an offer from a sibling inquiry on the same listing", async () => {
    const f = await fixture();
    const siblingId = await f.t.run((ctx) =>
      ctx.db.insert("serviceInquiries", {
        listingId: f.args.listingId,
        clientId: f.otherUserId,
        freelancerId: f.args.freelancerId,
        status: "open",
      }),
    );
    const siblingOffer = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      inquiryId: siblingId,
      sessionToken: f.freelancerToken,
      operationId: "sibling-proposal",
      terms: initialTerms,
    });
    await expectRejection(f, "NOT_FOUND", { offerId: siblingOffer.offerId });
  });

  it.each(["clientId", "freelancerId"] as const)("rejects the wrong %s", async (role) => {
    const f = await fixture();
    await expectRejection(f, "NOT_FOUND", { [role]: f.otherUserId });
  });

  it("rejects a different listing even when the same freelancer owns it", async () => {
    const f = await fixture();
    await expectRejection(f, "NOT_FOUND", { listingId: f.otherListingId });
  });

  it("rejects the linked listing after a change of owner", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.args.listingId, { ownerId: f.otherUserId }));
    await expectRejection(f, "NOT_FOUND");
  });

  it.each([
    ["different current pointer", { currentVersion: 3 }],
    ["different accepted pointer", { acceptedVersion: 1 }],
    ["absent accepted pointer", { acceptedVersion: undefined }],
  ] as const)("rejects an offer with a %s", async (_label, patch) => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.args.offerId, patch));
    await expectRejection(f, "CONFLICT");
  });

  it.each([
    ["missing version row", "NOT_FOUND"],
    ["wrong proposer", "NOT_FOUND"],
    ["absent decision", "CONFLICT"],
    ["declined decision", "CONFLICT"],
    ["wrong decision actor", "NOT_FOUND"],
  ] as const)("rejects inconsistent acceptance records with a %s", async (problem, code) => {
    const f = await fixture();
    await f.t.run(async (ctx) => {
      const version = await ctx.db
        .query("serviceOfferVersions")
        .withIndex("by_offerId_versionNumber", (q) =>
          q.eq("offerId", f.args.offerId).eq("versionNumber", f.args.expectedVersion),
        )
        .unique();
      if (!version?.decision) throw new Error("Expected an accepted fixture version.");
      switch (problem) {
        case "missing version row":
          await ctx.db.delete(version._id);
          break;
        case "wrong proposer":
          await ctx.db.patch(version._id, { proposedByUserId: f.otherUserId });
          break;
        case "absent decision":
          await ctx.db.patch(version._id, { decision: undefined });
          break;
        case "declined decision":
          await ctx.db.patch(version._id, {
            decision: { ...version.decision, status: "declined" },
          });
          break;
        case "wrong decision actor":
          await ctx.db.patch(version._id, {
            decision: { ...version.decision, decidedByUserId: f.otherUserId },
          });
          break;
      }
    });
    await expectRejection(f, code);
  });

  it.each([
    { scope: `${acceptedTerms.scope} ` },
    { deliverables: "Written audit." },
    { amount: `${acceptedTerms.amount}0` },
    { assetContractId: `${acceptedTerms.assetContractId} ` },
    { deliveryDeadlineAt: acceptedTerms.deliveryDeadlineAt + 1 },
    { reviewWindowSeconds: acceptedTerms.reviewWindowSeconds + 86_400 },
  ])("rejects a change to exactly one term %o", async (patch) => {
    await expectRejection(await fixture(), "CONFLICT", {
      expectedTerms: { ...acceptedTerms, ...patch },
    });
  });
});
