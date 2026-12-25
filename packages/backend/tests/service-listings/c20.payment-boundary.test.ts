import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const OWNER_WALLET = wallet("G", "A");
const CLIENT_WALLET = wallet("C", "B");

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const fundedJob = await seedFundedJob(ctx, {
      client: {
        walletAddress: OWNER_WALLET,
        walletType: "external_wallet",
        createdAt: 1,
      },
      freelancer: {
        walletAddress: CLIENT_WALLET,
        walletType: "passkey_smart_account",
        createdAt: 2,
      },
    });

    await ctx.db.patch(fundedJob.clientId, { onboardingCompletedAt: 10 });
    await ctx.db.patch(fundedJob.freelancerId, { onboardingCompletedAt: 20 });
    return {
      ...fundedJob,
      clientId: fundedJob.freelancerId,
      ownerId: fundedJob.clientId,
    };
  });

  return {
    t,
    ...seeded,
    ownerToken: await signSession(OWNER_WALLET),
    clientToken: await signSession(CLIENT_WALLET),
  };
}

async function paymentSnapshot(t: Awaited<ReturnType<typeof fixture>>["t"]) {
  return await t.run(readPaymentSnapshot);
}

async function expectPaymentSnapshot(
  t: Awaited<ReturnType<typeof fixture>>["t"],
  expected: Awaited<ReturnType<typeof paymentSnapshot>>,
) {
  expect(await paymentSnapshot(t)).toStrictEqual(expected);
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C20 connected service inquiry payment boundary", () => {
  it("publishes, discovers, requests, and unpublishes without changing payment records", async () => {
    const f = await fixture();
    const listingId = await f.t.mutation(api.service_listings.createServiceListingDraft, {
      sessionToken: f.ownerToken,
      title: "Stellar interface development",
      description: "A focused service for building accessible Stellar interfaces.",
      category: "development",
    });
    const ownerArgs = { sessionToken: f.ownerToken, listingId };
    const paymentBefore = await paymentSnapshot(f.t);

    expect(paymentBefore.escrows).toHaveLength(1);
    expect(paymentBefore.escrows[0]._id).toBe(f.escrowId);
    expect(paymentBefore.transactions).toHaveLength(1);
    await expectPaymentSnapshot(f.t, paymentBefore);
    expect(await f.t.run((ctx) => ctx.db.query("serviceInquiries").collect())).toEqual([]);

    vi.setSystemTime(FIXED_TEST_TIME + 1_000);
    await expect(
      f.t.mutation(api.service_listings.publishOwnedServiceListing, ownerArgs),
    ).resolves.toEqual({ listingId, status: "published" });
    await expectPaymentSnapshot(f.t, paymentBefore);

    const browseArgs = { paginationOpts: { cursor: null, numItems: 50 } };
    const browse = await f.t.query(api.service_listings.listPublishedListings, browseArgs);
    const search = await f.t.query(api.service_listings.listPublishedListings, {
      ...browseArgs,
      search: "Stellar interface",
      category: "development",
    });
    const detail = await f.t.query(api.service_listings.getPublishedListing, {
      listingId,
    });
    expect(browse.page).toContainEqual(
      expect.objectContaining({ _id: listingId, title: "Stellar interface development" }),
    );
    expect(search.page).toContainEqual(expect.objectContaining({ _id: listingId }));
    expect(detail).toMatchObject({
      _id: listingId,
      title: "Stellar interface development",
      freelancer: { displayName: "Highrable participant" },
    });
    await expectPaymentSnapshot(f.t, paymentBefore);

    const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.clientToken,
      listingId,
    });
    const inquiry = await f.t.run((ctx) => ctx.db.get(inquiryId));
    expect(inquiry).toMatchObject({
      _id: inquiryId,
      listingId,
      clientId: f.clientId,
      freelancerId: f.ownerId,
      status: "open",
    });
    expect(
      await f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.clientToken,
        listingId,
      }),
    ).toBe(inquiryId);
    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId,
        sessionToken: f.ownerToken,
      }),
    ).resolves.toEqual({ inquiryId, status: "closed" });
    await expect(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.clientToken,
        listingId,
      }),
    ).resolves.toBe(inquiryId);
    expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "closed" });
    const closedThread = await f.t.query(api.conversations.getConversationByParent, {
      parentType: "service_inquiry",
      parentId: inquiryId,
      sessionToken: f.clientToken,
    });
    expect(closedThread).toMatchObject({ status: "locked", parentId: inquiryId });
    const inquiryBeforeUnpublish = await f.t.run((ctx) =>
      ctx.db.query("serviceInquiries").collect(),
    );
    expect(inquiryBeforeUnpublish).toStrictEqual([{ ...inquiry, status: "closed" }]);
    await expectPaymentSnapshot(f.t, paymentBefore);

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
    expect(await f.t.run((ctx) => ctx.db.query("serviceInquiries").collect())).toStrictEqual(
      inquiryBeforeUnpublish,
    );
    await expect(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.clientToken,
        listingId,
      }),
    ).rejects.toMatchObject({ data: { code: "NOT_FOUND" } });
    expect(await f.t.run((ctx) => ctx.db.query("serviceInquiries").collect())).toStrictEqual(
      inquiryBeforeUnpublish,
    );
    await expectPaymentSnapshot(f.t, paymentBefore);
  });
});
