import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

import type { Id } from "../../convex/_generated/dataModel";
import type { QueryCtx } from "../../convex/_generated/server";

const clientWallet = wallet("G", "A");
const freelancerWallet = wallet("C", "B");
const outsiderWallet = wallet("G", "C");
const networkPassphrase = Networks.TESTNET;
const stablecoinIssuer = Keypair.random().publicKey();
const stablecoinContractId = new Asset("USDC", stablecoinIssuer).contractId(networkPassphrase);

const initialTerms = {
  scope: "Review the service request flow.",
  deliverables: "Written audit and prioritized fixes.",
  amount: "125.0100000",
  assetContractId: stablecoinContractId,
  deliveryDeadlineAt: FIXED_TEST_TIME + 7 * 86_400_000,
  reviewWindowSeconds: 172_800,
};

const revisedTerms = {
  ...initialTerms,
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
      description: "An inquiry listing for the offer revision tests.",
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

function proposalArgs(
  inquiryId: string,
  sessionToken: string,
  operationId: string,
  terms = revisedTerms,
  expectedVersion?: number,
) {
  return {
    inquiryId,
    sessionToken,
    operationId,
    terms,
    ...(expectedVersion !== undefined ? { expectedVersion } : {}),
  };
}

async function expectError(request: Promise<unknown>, code: string) {
  await expect(request).rejects.toMatchObject({ data: { code } });
}

async function firstProposal(f: Awaited<ReturnType<typeof fixture>>) {
  return f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
    inquiryId: f.inquiryId,
    sessionToken: f.freelancerToken,
    operationId: "proposal-first-1",
    terms: initialTerms,
  });
}

async function seedDeclinedVersion(
  f: Awaited<ReturnType<typeof fixture>>,
  offerId: Id<"serviceOffers">,
) {
  await f.t.run(async (ctx) => {
    const firstVersion = await ctx.db
      .query("serviceOfferVersions")
      .withIndex("by_offerId_versionNumber", (q) => q.eq("offerId", offerId).eq("versionNumber", 1))
      .unique();
    if (!firstVersion) throw new Error("The first offer version was not stored.");
    await ctx.db.patch(firstVersion._id, {
      decision: {
        status: "declined",
        decidedByUserId: f.clientId,
        decidedAt: FIXED_TEST_TIME + 1,
        operationId: "decision-decline-1",
      },
    });
    await ctx.db.patch(f.inquiryId, { status: "open" });
  });
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
  configureAssets();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("C09 revise private service inquiry offers", () => {
  it("appends a pending revision, advances the current version, and keeps participant readback and side records intact", async () => {
    const f = await fixture();
    const first = await firstProposal(f);
    const beforeRevision = await f.t.run(readSnapshot);

    const revised = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken, "proposal-revision-2", revisedTerms, 1),
    });

    expect(revised).toStrictEqual({
      inquiryId: f.inquiryId,
      offerId: first.offerId,
      versionNumber: 2,
      proposedAt: FIXED_TEST_TIME,
      status: "offer_sent",
    });
    const afterRevision = await f.t.run(readSnapshot);
    expect(afterRevision.offers).toStrictEqual([
      { ...beforeRevision.offers[0], currentVersion: 2 },
    ]);
    expect(afterRevision.offerVersions).toHaveLength(2);
    expect(
      afterRevision.offerVersions.find((version) => version.versionNumber === 1),
    ).toStrictEqual(beforeRevision.offerVersions[0]);
    expect(
      afterRevision.offerVersions.find((version) => version.versionNumber === 2),
    ).toMatchObject({
      offerId: first.offerId,
      versionNumber: 2,
      terms: { ...revisedTerms, amount: "130.25" },
      proposedByUserId: f.freelancerId,
      proposedAt: FIXED_TEST_TIME,
      proposalOperationId: "proposal-revision-2",
    });
    expect(afterRevision.inquiries).toStrictEqual(
      beforeRevision.inquiries.map((inquiry) =>
        inquiry._id === f.inquiryId ? { ...inquiry, status: "offer_sent" } : inquiry,
      ),
    );
    expect(afterRevision.conversations).toStrictEqual(beforeRevision.conversations);
    expect(afterRevision.participants).toStrictEqual(beforeRevision.participants);
    expect(afterRevision.messages).toStrictEqual(beforeRevision.messages);
    expect(afterRevision.reads).toStrictEqual(beforeRevision.reads);
    expect(afterRevision.escrows).toStrictEqual(beforeRevision.escrows);
    expect(afterRevision.transactions).toStrictEqual(beforeRevision.transactions);

    const expectedRead = {
      status: "offer_sent",
      offer: {
        offerId: first.offerId,
        currentVersion: 2,
        versions: [
          {
            versionNumber: 1,
            terms: { ...initialTerms, amount: "125.01" },
            proposedByUserId: f.freelancerId,
            proposedAt: FIXED_TEST_TIME,
          },
          {
            versionNumber: 2,
            terms: { ...revisedTerms, amount: "130.25" },
            proposedByUserId: f.freelancerId,
            proposedAt: FIXED_TEST_TIME,
          },
        ],
      },
    };
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toStrictEqual(expectedRead);
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.freelancerToken,
      }),
    ).resolves.toStrictEqual(expectedRead);
  });

  it("reproposes from an open inquiry after a stored decline without changing the declined snapshot", async () => {
    const f = await fixture();
    const first = await firstProposal(f);
    await seedDeclinedVersion(f, first.offerId);
    const beforeReproposal = await f.t.run(readSnapshot);

    const reproposed = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken, "proposal-after-decline-2", revisedTerms, 1),
    });

    expect(reproposed).toMatchObject({
      offerId: first.offerId,
      versionNumber: 2,
      status: "offer_sent",
    });
    const afterReproposal = await f.t.run(readSnapshot);
    expect(
      afterReproposal.offerVersions.find((version) => version.versionNumber === 1),
    ).toStrictEqual(beforeReproposal.offerVersions.find((version) => version.versionNumber === 1));
    expect(
      afterReproposal.offerVersions.find((version) => version.versionNumber === 1)?.decision,
    ).toStrictEqual({
      status: "declined",
      decidedByUserId: f.clientId,
      decidedAt: FIXED_TEST_TIME + 1,
      operationId: "decision-decline-1",
    });
    expect(afterReproposal.offers[0]?.currentVersion).toBe(2);
    expect(afterReproposal.inquiries.find((inquiry) => inquiry._id === f.inquiryId)?.status).toBe(
      "offer_sent",
    );
    expect(afterReproposal.conversations).toStrictEqual(beforeReproposal.conversations);
    expect(afterReproposal.participants).toStrictEqual(beforeReproposal.participants);
    expect(afterReproposal.messages).toStrictEqual(beforeReproposal.messages);
    expect(afterReproposal.reads).toStrictEqual(beforeReproposal.reads);
    expect(afterReproposal.escrows).toStrictEqual(beforeReproposal.escrows);
    expect(afterReproposal.transactions).toStrictEqual(beforeReproposal.transactions);
  });

  it("replays historical proposals after a newer version without writing", async () => {
    const f = await fixture();
    const first = await firstProposal(f);
    const second = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken, "proposal-revision-2", revisedTerms, 1),
    });
    vi.setSystemTime(initialTerms.deliveryDeadlineAt + 1);
    vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", "");
    await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { status: "closed" }));
    const beforeReplay = await f.t.run(readSnapshot);

    await expect(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: await signSession(freelancerWallet),
        operationId: "proposal-first-1",
        terms: initialTerms,
      }),
    ).resolves.toStrictEqual(first);
    await expect(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          f.inquiryId,
          await signSession(freelancerWallet),
          "proposal-revision-2",
          revisedTerms,
          1,
        ),
      }),
    ).resolves.toStrictEqual(second);
    expect(await f.t.run(readSnapshot)).toStrictEqual(beforeReplay);
  });

  it("conflicts when an operation ID is reused with changed terms or expected version", async () => {
    const f = await fixture();
    await firstProposal(f);
    await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken, "proposal-revision-2", revisedTerms, 1),
    });
    const beforeRetry = await f.t.run(readSnapshot);

    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          f.inquiryId,
          f.freelancerToken,
          "proposal-revision-2",
          { ...revisedTerms, amount: "131" },
          1,
        ),
      }),
      "CONFLICT",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken, "proposal-revision-2", revisedTerms, 2),
      }),
      "CONFLICT",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(beforeRetry);
  });

  it("allows only one competing revision from the same expected version", async () => {
    const f = await fixture();
    const first = await firstProposal(f);
    const beforeRevision = await f.t.run(readSnapshot);
    const competing = await Promise.allSettled([
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken, "proposal-compete-a", revisedTerms, 1),
      }),
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          f.inquiryId,
          f.freelancerToken,
          "proposal-compete-b",
          { ...revisedTerms, amount: "140" },
          1,
        ),
      }),
    ]);

    expect(competing.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejection = competing.find((result) => result.status === "rejected");
    expect(rejection).toMatchObject({ status: "rejected", reason: { data: { code: "CONFLICT" } } });
    const afterRevision = await f.t.run(readSnapshot);
    expect(afterRevision.offers[0]).toMatchObject({ _id: first.offerId, currentVersion: 2 });
    expect(afterRevision.offerVersions).toHaveLength(2);
    expect(afterRevision.conversations).toStrictEqual(beforeRevision.conversations);
    expect(afterRevision.messages).toStrictEqual(beforeRevision.messages);
    expect(afterRevision.escrows).toStrictEqual(beforeRevision.escrows);
    expect(afterRevision.transactions).toStrictEqual(beforeRevision.transactions);
  });

  it.each([
    { label: "missing", expectedVersion: undefined },
    { label: "zero", expectedVersion: 0 },
    { label: "negative", expectedVersion: -1 },
    { label: "fractional", expectedVersion: 1.5 },
    { label: "stale", expectedVersion: 2 },
  ])("rejects a $label expected version without writes", async ({ expectedVersion }) => {
    const f = await fixture();
    await firstProposal(f);
    const before = await f.t.run(readSnapshot);
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          f.inquiryId,
          f.freelancerToken,
          `proposal-invalid-${String(expectedVersion)}`,
          revisedTerms,
          expectedVersion,
        ),
      }),
      "CONFLICT",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);
  });

  it("reuses terms validation for revisions and rejects an expected version on a first proposal", async () => {
    const existing = await fixture();
    await firstProposal(existing);
    const beforeRevision = await existing.t.run(readSnapshot);
    await expectError(
      existing.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          existing.inquiryId,
          existing.freelancerToken,
          "proposal-invalid-terms",
          { ...revisedTerms, scope: "   " },
          1,
        ),
      }),
      "BAD_REQUEST",
    );
    expect(await existing.t.run(readSnapshot)).toStrictEqual(beforeRevision);

    const first = await fixture();
    const beforeFirst = await first.t.run(readSnapshot);
    await expectError(
      first.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          first.inquiryId,
          first.freelancerToken,
          "proposal-with-version",
          revisedTerms,
          1,
        ),
      }),
      "CONFLICT",
    );
    expect(await first.t.run(readSnapshot)).toStrictEqual(beforeFirst);
  });

  it("authorizes the freelancer and linked listing before replaying an operation", async () => {
    const f = await fixture();
    await firstProposal(f);
    const before = await f.t.run(readSnapshot);

    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: "invalid-token",
        operationId: "proposal-first-1",
        terms: initialTerms,
      }),
      "FORBIDDEN",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
        operationId: "proposal-first-1",
        terms: initialTerms,
      }),
      "FORBIDDEN",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.outsiderToken,
        operationId: "proposal-first-1",
        terms: initialTerms,
      }),
      "NOT_FOUND",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(before);

    await f.t.run((ctx) => ctx.db.delete(f.listingId));
    const beforeMissingListingReplay = await f.t.run(readSnapshot);
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.freelancerToken,
        operationId: "proposal-first-1",
        terms: initialTerms,
      }),
      "NOT_FOUND",
    );
    expect(await f.t.run(readSnapshot)).toStrictEqual(beforeMissingListingReplay);
  });

  it.each(["accepted", "closed"] as const)(
    "rejects fresh writes to an existing offer on a %s inquiry",
    async (status) => {
      const f = await fixture();
      const first = await firstProposal(f);
      if (status === "accepted") {
        await f.t.run(async (ctx) => {
          const version = await ctx.db
            .query("serviceOfferVersions")
            .withIndex("by_offerId_versionNumber", (q) =>
              q.eq("offerId", first.offerId).eq("versionNumber", 1),
            )
            .unique();
          if (!version) throw new Error("The first offer version was not stored.");
          await ctx.db.patch(version._id, {
            decision: {
              status: "accepted",
              decidedByUserId: f.clientId,
              decidedAt: FIXED_TEST_TIME + 1,
              operationId: "decision-accept-1",
            },
          });
          await ctx.db.patch(first.offerId, { acceptedVersion: 1 });
          await ctx.db.patch(f.inquiryId, { status: "accepted" });
        });
      } else {
        await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { status: "closed" }));
      }
      const before = await f.t.run(readSnapshot);

      await expectError(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          ...proposalArgs(f.inquiryId, f.freelancerToken, `proposal-on-${status}`, revisedTerms, 1),
        }),
        "BAD_REQUEST",
      );
      await expectError(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken: f.freelancerToken,
          operationId: `proposal-without-version-${status}`,
          terms: revisedTerms,
        }),
        "CONFLICT",
      );
      expect(await f.t.run(readSnapshot)).toStrictEqual(before);
    },
  );
});
