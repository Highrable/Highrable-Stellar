import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const clientWallet = wallet("G", "A");
const siblingClientWallet = wallet("C", "C");
const freelancerWallet = wallet("G", "B");
const outsiderWallet = wallet("C", "D");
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

type TWalletType = "external_wallet" | "passkey_smart_account";

async function fixture(walletTypes: { client: TWalletType; freelancer: TWalletType }) {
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
      walletType:
        walletTypes.client === "external_wallet" ? "passkey_smart_account" : "external_wallet",
      createdAt: 3,
      onboardingCompletedAt: FIXED_TEST_TIME,
    });
    await ctx.db.insert("users", {
      walletAddress: outsiderWallet,
      walletType: "external_wallet",
      createdAt: 4,
    });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Private service offer listing",
      description: "A published listing used by signed offer authorization tests.",
      category: "development",
      status: "published",
      publishedAt: FIXED_TEST_TIME,
      createdAt: FIXED_TEST_TIME,
      updatedAt: FIXED_TEST_TIME,
    });
    return { clientId, freelancerId, siblingClientId, listingId };
  });

  const clientToken = await signSession(clientWallet);
  const siblingClientToken = await signSession(siblingClientWallet);
  const freelancerToken = await signSession(freelancerWallet);
  const outsiderToken = await signSession(outsiderWallet);
  const inquiryId = await t.mutation(api.service_listings.requestServiceListing, {
    listingId: seeded.listingId,
    sessionToken: clientToken,
  });
  const siblingInquiryId = await t.mutation(api.service_listings.requestServiceListing, {
    listingId: seeded.listingId,
    sessionToken: siblingClientToken,
  });

  return {
    t,
    ...seeded,
    inquiryId,
    siblingInquiryId,
    clientToken,
    siblingClientToken,
    freelancerToken,
    outsiderToken,
  };
}

type TFixture = Awaited<ReturnType<typeof fixture>>;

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

async function expectCode(request: Promise<unknown>, code: string, message: string) {
  await expect(request).rejects.toMatchObject({ data: { code, message } });
}

async function expectDeniedWithoutWrites(
  f: TFixture,
  request: () => Promise<unknown>,
  code: string,
  message: string,
) {
  const before = await snapshot(f);
  await expectCode(request(), code, message);
  expect(await snapshot(f)).toStrictEqual(before);
}

async function propose(
  f: TFixture,
  inquiryId: string,
  operationId: string,
  proposalTerms = terms,
  expectedVersion?: number,
  sessionToken = f.freelancerToken,
) {
  return await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
    inquiryId,
    sessionToken,
    operationId,
    ...(expectedVersion === undefined ? {} : { expectedVersion }),
    terms: proposalTerms,
  });
}

function decideArgs(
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

describe("C11 signed service inquiry offer authorization", () => {
  it.each([
    {
      client: "external_wallet" as const,
      freelancer: "passkey_smart_account" as const,
      description: "external-wallet client and passkey freelancer",
      decision: "accepted" as const,
    },
    {
      client: "external_wallet" as const,
      freelancer: "passkey_smart_account" as const,
      description: "external-wallet client and passkey freelancer",
      decision: "declined" as const,
    },
    {
      client: "passkey_smart_account" as const,
      freelancer: "external_wallet" as const,
      description: "passkey client and external-wallet freelancer",
      decision: "accepted" as const,
    },
    {
      client: "passkey_smart_account" as const,
      freelancer: "external_wallet" as const,
      description: "passkey client and external-wallet freelancer",
      decision: "declined" as const,
    },
  ])(
    "shares authorized offer history for $description and a $decision decision",
    async ({ decision, client, freelancer }) => {
      const f = await fixture({ client, freelancer });
      const first = await propose(f, f.inquiryId, `first-${f.inquiryId}`);
      const sibling = await propose(f, f.siblingInquiryId, `first-${f.siblingInquiryId}`, {
        ...terms,
        scope: "Sibling inquiry private scope.",
        amount: "180.00",
      });

      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        await expect(
          f.t.action(api.service_inquiries.getServiceInquiryOffer, {
            inquiryId: f.inquiryId,
            sessionToken,
          }),
        ).resolves.toStrictEqual({
          status: "offer_sent",
          offer: {
            offerId: first.offerId,
            currentVersion: 1,
            versions: [
              {
                versionNumber: 1,
                terms: { ...terms, amount: "125.01" },
                proposedByUserId: f.freelancerId,
                proposedAt: FIXED_TEST_TIME,
              },
            ],
          },
        });
      }

      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken: f.siblingClientToken,
        }),
      ).resolves.toBeNull();
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken: f.outsiderToken,
        }),
      ).resolves.toBeNull();

      const siblingHistory = await f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: f.siblingInquiryId,
        sessionToken: f.siblingClientToken,
      });
      expect(siblingHistory).toMatchObject({
        offer: {
          offerId: sibling.offerId,
          versions: [{ terms: { scope: "Sibling inquiry private scope.", amount: "180" } }],
        },
      });

      const revisionOperationId = `revision-${f.inquiryId}`;
      const revision = await propose(f, f.inquiryId, revisionOperationId, revisedTerms, 1);
      expect(revision).toMatchObject({ offerId: first.offerId, versionNumber: 2 });

      const beforeProposalReplay = await snapshot(f);
      await expect(propose(f, f.inquiryId, `first-${f.inquiryId}`)).resolves.toStrictEqual(first);
      await expect(
        propose(f, f.inquiryId, revisionOperationId, revisedTerms, 1),
      ).resolves.toStrictEqual(revision);
      expect(await snapshot(f)).toStrictEqual(beforeProposalReplay);

      for (const sessionToken of [f.clientToken, f.freelancerToken]) {
        const history = await f.t.action(api.service_inquiries.getServiceInquiryOffer, {
          inquiryId: f.inquiryId,
          sessionToken,
        });
        expect(history).toMatchObject({
          status: "offer_sent",
          offer: {
            offerId: first.offerId,
            currentVersion: 2,
            versions: [
              { versionNumber: 1, terms: { ...terms, amount: "125.01" } },
              { versionNumber: 2, terms: revisedTerms },
            ],
          },
        });
        expect(JSON.stringify(history)).not.toContain("proposalOperationId");
        expect(JSON.stringify(history)).not.toContain("operationId");
        expect(JSON.stringify(history)).not.toContain("_creationTime");
      }

      await expectDeniedWithoutWrites(
        f,
        () =>
          f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
            ...decideArgs(
              f.inquiryId,
              first.offerId,
              f.clientToken,
              "stale-decision",
              1,
              "accepted",
            ),
          }),
        "CONFLICT",
        "The service offer version changed. Refresh before deciding.",
      );
      const accepted = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
        ...decideArgs(f.inquiryId, first.offerId, f.clientToken, "current-decision", 2, decision),
      });
      expect(accepted).toMatchObject({
        inquiryId: f.inquiryId,
        offerId: first.offerId,
        versionNumber: 2,
        decision,
        decidedAt: FIXED_TEST_TIME,
        status: decision === "accepted" ? "accepted" : "open",
      });
      const acceptedSnapshot = await snapshot(f);
      expect(acceptedSnapshot.inquiries.find(({ _id }) => _id === f.inquiryId)?.status).toBe(
        decision === "accepted" ? "accepted" : "open",
      );
      expect(
        acceptedSnapshot.offerVersions.find(
          ({ offerId, versionNumber }) => offerId === first.offerId && versionNumber === 2,
        )?.decision,
      ).toMatchObject({
        status: decision,
        decidedByUserId: f.clientId,
        decidedAt: FIXED_TEST_TIME,
        operationId: "current-decision",
      });
      expect(
        acceptedSnapshot.offers.find(({ _id }) => _id === first.offerId)?.acceptedVersion,
      ).toBe(decision === "accepted" ? 2 : undefined);
      const beforeDecisionReplay = await snapshot(f);
      await expect(
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          ...decideArgs(f.inquiryId, first.offerId, f.clientToken, "current-decision", 2, decision),
        }),
      ).resolves.toStrictEqual(accepted);
      expect(await snapshot(f)).toStrictEqual(beforeDecisionReplay);
    },
  );

  it.each([
    { client: "external_wallet" as const, freelancer: "passkey_smart_account" as const },
    { client: "passkey_smart_account" as const, freelancer: "external_wallet" as const },
  ])("denies invalid sessions and swapped participant roles", async (walletTypes) => {
    const f = await fixture(walletTypes);
    const first = await propose(f, f.inquiryId, `proposal-${f.inquiryId}`);
    await propose(f, f.inquiryId, `revision-${f.inquiryId}`, revisedTerms, 1);
    const expiredToken = await signSession(clientWallet, Date.now() - 1);

    const sessionCases = [
      { label: "invalid", token: "invalid-token" },
      { label: "expired", token: expiredToken },
    ];
    for (const { label, token } of sessionCases) {
      await expectDeniedWithoutWrites(
        f,
        () =>
          f.t.action(api.service_inquiries.getServiceInquiryOffer, {
            inquiryId: f.inquiryId,
            sessionToken: token,
          }),
        "FORBIDDEN",
        "A valid Highrable session is required.",
      );
      await expectDeniedWithoutWrites(
        f,
        () => propose(f, f.inquiryId, `invalid-first-${label}`, terms, undefined, token),
        "FORBIDDEN",
        "A valid Highrable session is required.",
      );
      await expectDeniedWithoutWrites(
        f,
        () => propose(f, f.inquiryId, `invalid-revision-${label}`, revisedTerms, 2, token),
        "FORBIDDEN",
        "A valid Highrable session is required.",
      );
      await expectDeniedWithoutWrites(
        f,
        () =>
          f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
            ...decideArgs(
              f.inquiryId,
              first.offerId,
              token,
              `invalid-decision-${label}`,
              2,
              "accepted",
            ),
          }),
        "FORBIDDEN",
        "A valid Highrable session is required.",
      );
    }

    await expectDeniedWithoutWrites(
      f,
      () => propose(f, f.inquiryId, `proposal-${f.inquiryId}`, terms, undefined, f.clientToken),
      "FORBIDDEN",
      "Only the assigned freelancer can propose an offer.",
    );
    await expectDeniedWithoutWrites(
      f,
      () => propose(f, f.inquiryId, `revision-${f.inquiryId}`, revisedTerms, 1, f.clientToken),
      "FORBIDDEN",
      "Only the assigned freelancer can propose an offer.",
    );

    await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      ...decideArgs(f.inquiryId, first.offerId, f.clientToken, "decision-replay", 2, "accepted"),
    });
    await expectDeniedWithoutWrites(
      f,
      () =>
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          ...decideArgs(
            f.inquiryId,
            first.offerId,
            f.freelancerToken,
            "decision-replay",
            2,
            "accepted",
          ),
        }),
      "FORBIDDEN",
      "Only the assigned client can decide an offer.",
    );
  });

  it("hides sibling and outsider offers and rejects cross-inquiry offer IDs before writes", async () => {
    const f = await fixture({ client: "external_wallet", freelancer: "passkey_smart_account" });
    const first = await propose(f, f.inquiryId, `proposal-${f.inquiryId}`);
    const sibling = await propose(f, f.siblingInquiryId, `proposal-${f.siblingInquiryId}`, {
      ...terms,
      scope: "Sibling inquiry private scope.",
      amount: "180.00",
    });
    const outsiderDecision = decideArgs(
      f.inquiryId,
      first.offerId,
      f.outsiderToken,
      "outsider-decision",
      1,
      "accepted",
    );

    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: f.siblingInquiryId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toBeNull();
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryOffer, {
        inquiryId: f.inquiryId,
        sessionToken: f.outsiderToken,
      }),
    ).resolves.toBeNull();
    await expectDeniedWithoutWrites(
      f,
      () =>
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          ...outsiderDecision,
        }),
      "NOT_FOUND",
      "Service inquiry not found.",
    );
    await expectDeniedWithoutWrites(
      f,
      () => propose(f, f.inquiryId, "outsider-proposal", terms, undefined, f.outsiderToken),
      "NOT_FOUND",
      "Service inquiry not found.",
    );
    await expectDeniedWithoutWrites(
      f,
      () =>
        propose(f, f.inquiryId, "sibling-client-proposal", terms, undefined, f.siblingClientToken),
      "NOT_FOUND",
      "Service inquiry not found.",
    );
    await expectDeniedWithoutWrites(
      f,
      () =>
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          ...decideArgs(
            f.inquiryId,
            sibling.offerId,
            f.clientToken,
            `proposal-${f.siblingInquiryId}`,
            1,
            "accepted",
          ),
        }),
      "NOT_FOUND",
      "Service inquiry not found.",
    );
    await expectDeniedWithoutWrites(
      f,
      () =>
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          ...decideArgs(
            f.inquiryId,
            sibling.offerId,
            f.freelancerToken,
            "cross-inquiry-freelancer",
            1,
            "accepted",
          ),
        }),
      "NOT_FOUND",
      "Service inquiry not found.",
    );

    const siblingAccepted = await f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
      ...decideArgs(
        f.siblingInquiryId,
        sibling.offerId,
        f.siblingClientToken,
        "sibling-accept",
        1,
        "accepted",
      ),
    });
    expect(siblingAccepted.status).toBe("accepted");
    await expectDeniedWithoutWrites(
      f,
      () =>
        f.t.mutation(api.service_inquiries.decideServiceInquiryOffer, {
          ...decideArgs(
            f.inquiryId,
            sibling.offerId,
            f.clientToken,
            "sibling-accept",
            1,
            "accepted",
          ),
        }),
      "NOT_FOUND",
      "Service inquiry not found.",
    );
  });
});
