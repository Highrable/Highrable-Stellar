import { Asset, Keypair, Networks } from "@stellar/stellar-sdk";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { QueryCtx } from "../../convex/_generated/server";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const clientWallet = wallet("G", "A");
const freelancerWallet = wallet("C", "B");
const outsiderWallet = wallet("G", "C");
const networkPassphrase = Networks.TESTNET;
const stablecoinIssuer = Keypair.random().publicKey();
const stablecoinContractId = new Asset("USDC", stablecoinIssuer).contractId(networkPassphrase);
const nativeXlmContractId = Asset.native().contractId(networkPassphrase);

const initialTerms = {
  scope: "  Audit the service request flow.\nDocument accessibility gaps.  ",
  deliverables: "  Written audit and prioritized fixes.  ",
  amount: "125.0100000",
  assetContractId: stablecoinContractId,
  deliveryDeadlineAt: FIXED_TEST_TIME + 7 * 86_400_000,
  reviewWindowSeconds: 172_800,
};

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
    const outsiderId = await ctx.db.insert("users", {
      walletAddress: outsiderWallet,
      walletType: "external_wallet",
      createdAt: 3,
    });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Private service offer listing",
      description: "An inquiry listing for the first offer tests.",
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

function configureAssets() {
  vi.stubEnv("NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE", networkPassphrase);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", stablecoinContractId);
  vi.stubEnv("NEXT_PUBLIC_STABLECOIN_DECIMALS", "7");
  vi.stubEnv("NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID", nativeXlmContractId);
}

function proposalArgs(
  inquiryId: string,
  sessionToken: string,
  terms = initialTerms,
  operationId = "  proposal-first-1  ",
) {
  return { inquiryId, sessionToken, operationId, terms };
}

async function expectError(request: Promise<unknown>, code: string) {
  await expect(request).rejects.toMatchObject({ data: { code } });
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
  configureAssets();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("C06 propose first private service inquiry offer", () => {
  it.each([
    { client: "external_wallet", freelancer: "passkey_smart_account" },
    { client: "passkey_smart_account", freelancer: "external_wallet" },
  ] as const)(
    "stores version 1 for signed participants ($client client, $freelancer freelancer)",
    async (walletTypes) => {
      const f = await fixture(walletTypes);
      const before = await f.t.run(readRelatedSnapshot);
      const result = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken),
      });

      expect(result).toStrictEqual({
        inquiryId: f.inquiryId,
        offerId: expect.any(String),
        versionNumber: 1,
        proposedAt: FIXED_TEST_TIME,
        status: "offer_sent",
      });
      expect(await f.t.run(readRelatedSnapshot)).toMatchObject({
        ...before,
        inquiries: before.inquiries.map((inquiry) =>
          inquiry._id === f.inquiryId ? { ...inquiry, status: "offer_sent" } : inquiry,
        ),
        offers: [
          {
            _id: result.offerId,
            inquiryId: f.inquiryId,
            currentVersion: 1,
            _creationTime: expect.any(Number),
          },
        ],
        offerVersions: [
          {
            _id: expect.any(String),
            _creationTime: expect.any(Number),
            offerId: result.offerId,
            versionNumber: 1,
            terms: {
              ...initialTerms,
              scope: "Audit the service request flow.\nDocument accessibility gaps.",
              deliverables: "Written audit and prioritized fixes.",
              amount: "125.01",
            },
            proposedByUserId: f.freelancerId,
            proposedAt: FIXED_TEST_TIME,
            proposalOperationId: "proposal-first-1",
          },
        ],
      });

      const expectedRead = {
        status: "offer_sent",
        offer: {
          offerId: result.offerId,
          currentVersion: 1,
          versions: [
            {
              versionNumber: 1,
              terms: {
                ...initialTerms,
                scope: "Audit the service request flow.\nDocument accessibility gaps.",
                deliverables: "Written audit and prioritized fixes.",
                amount: "125.01",
              },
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

      const after = await f.t.run(readRelatedSnapshot);
      expect(after.conversations).toStrictEqual(before.conversations);
      expect(after.participants).toStrictEqual(before.participants);
      expect(after.messages).toStrictEqual(before.messages);
      expect(after.reads).toStrictEqual(before.reads);
      expect(after.escrows).toStrictEqual(before.escrows);
      expect(after.transactions).toStrictEqual(before.transactions);
    },
  );

  it("replays the stored receipt before status, deadline, and asset configuration checks", async () => {
    const f = await fixture();
    const original = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken),
    });
    vi.setSystemTime(initialTerms.deliveryDeadlineAt + 1);
    await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { status: "closed" }));
    vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID", "");
    const beforeReplay = await f.t.run(readRelatedSnapshot);

    await expect(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          f.inquiryId,
          await signSession(freelancerWallet),
          {
            ...initialTerms,
            scope: "Audit the service request flow.\nDocument accessibility gaps.",
          },
          "proposal-first-1",
        ),
      }),
    ).resolves.toStrictEqual(original);
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(beforeReplay);
  });

  it("allows the assigned freelancer to propose after listing unpublication", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.patch(f.listingId, { status: "draft", publishedAt: undefined }));
    const result = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken),
    });
    expect(result.status).toBe("offer_sent");
  });

  it("resolves a configured classic stablecoin issuer to the proposal asset contract ID", async () => {
    const f = await fixture();
    vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", stablecoinIssuer);
    const result = await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken),
    });
    expect(result.status).toBe("offer_sent");
  });

  it("rejects invalid terms and missing asset configuration without writes", async () => {
    const invalidCases = [
      { label: "empty scope", terms: { ...initialTerms, scope: "  " } },
      { label: "long scope", terms: { ...initialTerms, scope: "x".repeat(2_001) } },
      { label: "empty deliverables", terms: { ...initialTerms, deliverables: "\n " } },
      { label: "zero amount", terms: { ...initialTerms, amount: "0.0000000" } },
      { label: "exponent amount", terms: { ...initialTerms, amount: "1e2" } },
      { label: "too much precision", terms: { ...initialTerms, amount: "1.00000001" } },
      {
        label: "above i128 token units",
        terms: { ...initialTerms, amount: "170141183460469231731687303715884105728" },
      },
      {
        label: "unsupported asset",
        terms: { ...initialTerms, assetContractId: nativeXlmContractId + "A" },
      },
      {
        label: "deadline too soon",
        terms: { ...initialTerms, deliveryDeadlineAt: FIXED_TEST_TIME + 30 * 60_000 - 1 },
      },
      { label: "invalid deadline", terms: { ...initialTerms, deliveryDeadlineAt: 1.5 } },
      {
        label: "review window not whole days",
        terms: { ...initialTerms, reviewWindowSeconds: 129_600 },
      },
      {
        label: "review window too long",
        terms: { ...initialTerms, reviewWindowSeconds: 31 * 86_400 },
      },
    ];

    for (const invalidCase of invalidCases) {
      const f = await fixture();
      const before = await f.t.run(readRelatedSnapshot);
      await expectError(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          ...proposalArgs(f.inquiryId, f.freelancerToken, invalidCase.terms),
        }),
        "BAD_REQUEST",
      );
      expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
    }

    const xlm = await fixture();
    const xlmResult = await xlm.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(xlm.inquiryId, xlm.freelancerToken, {
        ...initialTerms,
        amount: "1.0000000",
        assetContractId: nativeXlmContractId,
      }),
    });
    expect(xlmResult.status).toBe("offer_sent");

    const defaultPrecision = await fixture();
    vi.stubEnv("NEXT_PUBLIC_STABLECOIN_DECIMALS", "");
    const defaultPrecisionResult = await defaultPrecision.t.mutation(
      api.service_inquiries.proposeServiceInquiryOffer,
      {
        ...proposalArgs(defaultPrecision.inquiryId, defaultPrecision.freelancerToken, {
          ...initialTerms,
          amount: "1.0000001",
        }),
      },
    );
    expect(defaultPrecisionResult.status).toBe("offer_sent");

    const f = await fixture();
    vi.stubEnv("NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID", "");
    vi.stubEnv("NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID", "");
    const before = await f.t.run(readRelatedSnapshot);
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken),
      }),
      "BAD_REQUEST",
    );
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
  });

  it("returns forbidden for invalid sessions and the stored client, and not found for outsiders", async () => {
    const f = await fixture();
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

    for (const sessionToken of [
      "",
      "invalid-token",
      await signSession(freelancerWallet, Date.now() - 1),
    ]) {
      await expectError(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          ...proposalArgs(f.inquiryId, sessionToken),
        }),
        "FORBIDDEN",
      );
    }
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.clientToken),
      }),
      "FORBIDDEN",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.outsiderToken),
      }),
      "NOT_FOUND",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs("malformed-inquiry-id", f.freelancerToken),
      }),
      "NOT_FOUND",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(missingInquiryId, f.freelancerToken),
      }),
      "NOT_FOUND",
    );
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
    await f.t.run((ctx) => ctx.db.delete(f.listingId));
    const beforeMissingListing = await f.t.run(readRelatedSnapshot);
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken),
      }),
      "NOT_FOUND",
    );
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(beforeMissingListing);
    expect(before.inquiries).toHaveLength(1);
  });

  it.each(["closed", "accepted"] as const)(
    "rejects a first proposal on a %s inquiry without changing any records",
    async (status) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { status }));
      const before = await f.t.run(readRelatedSnapshot);
      await expectError(
        f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
          ...proposalArgs(f.inquiryId, f.freelancerToken),
        }),
        "BAD_REQUEST",
      );
      expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
    },
  );

  it("conflicts on a different operation ID or terms and preserves the first proposal", async () => {
    const f = await fixture();
    await f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(f.inquiryId, f.freelancerToken),
    });
    const before = await f.t.run(readRelatedSnapshot);

    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken, initialTerms, "proposal-first-2"),
      }),
      "CONFLICT",
    );
    await expectError(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(
          f.inquiryId,
          f.freelancerToken,
          { ...initialTerms, amount: "126" },
          "proposal-first-1",
        ),
      }),
      "CONFLICT",
    );
    expect(await f.t.run(readRelatedSnapshot)).toStrictEqual(before);
  });

  it("keeps proposal-before-close and close-before-proposal outcomes atomic", async () => {
    const proposalFirst = await fixture();
    const offer = await proposalFirst.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
      ...proposalArgs(proposalFirst.inquiryId, proposalFirst.freelancerToken),
    });
    const afterProposal = await proposalFirst.t.run(readRelatedSnapshot);
    await expectError(
      proposalFirst.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: proposalFirst.inquiryId,
        sessionToken: proposalFirst.clientToken,
      }),
      "BAD_REQUEST",
    );
    expect(await proposalFirst.t.run(readRelatedSnapshot)).toStrictEqual(afterProposal);
    expect(offer.status).toBe("offer_sent");

    const closeFirst = await fixture();
    const beforeClose = await closeFirst.t.run(readRelatedSnapshot);
    await expect(
      closeFirst.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId: closeFirst.inquiryId,
        sessionToken: closeFirst.clientToken,
      }),
    ).resolves.toStrictEqual({ inquiryId: closeFirst.inquiryId, status: "closed" });
    const afterClose = await closeFirst.t.run(readRelatedSnapshot);
    expect(afterClose.offers).toStrictEqual(beforeClose.offers);
    expect(afterClose.offerVersions).toStrictEqual(beforeClose.offerVersions);
    await expectError(
      closeFirst.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(closeFirst.inquiryId, closeFirst.freelancerToken),
      }),
      "BAD_REQUEST",
    );
    expect(await closeFirst.t.run(readRelatedSnapshot)).toStrictEqual(afterClose);
  });

  it("rejects invalid mutation arguments", async () => {
    const f = await fixture();
    await expect(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken),
        extra: true,
      } as never),
    ).rejects.toThrow();
    await expect(
      f.t.mutation(api.service_inquiries.proposeServiceInquiryOffer, {
        ...proposalArgs(f.inquiryId, f.freelancerToken),
        terms: { ...initialTerms, reviewWindowSeconds: "one day" },
      } as never),
    ).rejects.toThrow();
  });
});
