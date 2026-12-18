import { convexTest, type TestConvex } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Doc } from "../../convex/_generated/dataModel";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const {
  publishOwnedServiceListing: publish,
  unpublishOwnedServiceListing: unpublish,
  listOwnedListings,
  getOwnedListingForEdit,
} = api.service_listings;

const OWNER_WALLET = wallet("G", "A");
const PASSKEY_WALLET = wallet("C", "B");
const DRAFT_FIELDS = {
  status: "draft",
  title: "  Stellar   contract review  ",
  description: "  A plain-text description.\n\nA second line.  ",
  category: "development",
  createdAt: 100,
  updatedAt: 110,
} as const;

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      walletAddress: OWNER_WALLET,
      walletType: "external_wallet",
      onboardingCompletedAt: 10,
      createdAt: 1,
    });
    const passkeyId = await ctx.db.insert("users", {
      walletAddress: PASSKEY_WALLET,
      walletType: "passkey_smart_account",
      createdAt: 2,
    });
    const draftId = await ctx.db.insert("serviceListings", { ...DRAFT_FIELDS, ownerId });
    const passkeyDraftId = await ctx.db.insert("serviceListings", {
      ...DRAFT_FIELDS,
      ownerId: passkeyId,
    });
    const passkeyPublishedId = await ctx.db.insert("serviceListings", {
      ...DRAFT_FIELDS,
      ownerId: passkeyId,
      status: "published",
      publishedAt: 120,
      updatedAt: 120,
    });
    const missingId = await ctx.db.insert("serviceListings", { ...DRAFT_FIELDS, ownerId });
    await ctx.db.delete(missingId);

    return { ownerId, draftId, passkeyDraftId, passkeyPublishedId, missingId };
  });

  return { t, ...seeded, ownerToken: await signSession(OWNER_WALLET) };
}

function snapshotListings(t: TestConvex<typeof schema>) {
  return t.run((ctx) => ctx.db.query("serviceListings").collect());
}

async function expectOwnerReadback(
  t: TestConvex<typeof schema>,
  sessionToken: string,
  listing: Doc<"serviceListings">,
) {
  const detail = await t.action(getOwnedListingForEdit, { sessionToken, listingId: listing._id });
  expect(detail).toStrictEqual(listing);
  const { page } = await t.action(listOwnedListings, {
    sessionToken,
    paginationOpts: { cursor: null, numItems: 10 },
  });
  expect(page.find(({ _id }) => _id === listing._id)).toStrictEqual(listing);
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C07 owner-only service-listing publication", () => {
  it.each([
    { owner: "an external wallet", draft: "draftId", walletAddress: OWNER_WALLET },
    {
      owner: "a passkey without completed onboarding",
      draft: "passkeyDraftId",
      walletAddress: PASSKEY_WALLET,
    },
  ] as const)(
    "publishes, unpublishes, and republishes the same row for $owner",
    async ({ draft, walletAddress }) => {
      const f = await fixture();
      const listingId = f[draft];
      const sessionToken = await signSession(walletAddress);
      const args = { sessionToken, listingId };
      const original = (await f.t.run((ctx) => ctx.db.get(listingId)))!;

      const firstPublishedAt = FIXED_TEST_TIME + 1_000;
      vi.setSystemTime(firstPublishedAt);
      await expect(f.t.mutation(publish, args)).resolves.toEqual({
        listingId,
        status: "published",
      });
      const published = {
        ...original,
        status: "published" as const,
        publishedAt: firstPublishedAt,
        updatedAt: firstPublishedAt,
      };
      expect(await f.t.run((ctx) => ctx.db.get(listingId))).toStrictEqual(published);
      await expectOwnerReadback(f.t, sessionToken, published);

      vi.setSystemTime(firstPublishedAt + 1_000);
      await expect(f.t.mutation(publish, args)).resolves.toEqual({
        listingId,
        status: "published",
      });
      expect(await f.t.run((ctx) => ctx.db.get(listingId))).toStrictEqual(published);

      const unpublishedAt = firstPublishedAt + 2_000;
      vi.setSystemTime(unpublishedAt);
      await expect(f.t.mutation(unpublish, args)).resolves.toEqual({ listingId, status: "draft" });
      const draftAgain = { ...original, updatedAt: unpublishedAt };
      expect(await f.t.run((ctx) => ctx.db.get(listingId))).toStrictEqual(draftAgain);
      await expectOwnerReadback(f.t, sessionToken, draftAgain);

      vi.setSystemTime(unpublishedAt + 1_000);
      await expect(f.t.mutation(unpublish, args)).resolves.toEqual({ listingId, status: "draft" });
      expect(await f.t.run((ctx) => ctx.db.get(listingId))).toStrictEqual(draftAgain);

      const republishedAt = unpublishedAt + 2_000;
      vi.setSystemTime(republishedAt);
      await expect(f.t.mutation(publish, args)).resolves.toEqual({
        listingId,
        status: "published",
      });
      const republished = { ...published, publishedAt: republishedAt, updatedAt: republishedAt };
      expect(await f.t.run((ctx) => ctx.db.get(listingId))).toStrictEqual(republished);
      await expectOwnerReadback(f.t, sessionToken, republished);
    },
  );

  it.each([
    { transition: "publish", mutation: publish, status: "published", id: "passkeyDraftId" },
    { transition: "unpublish", mutation: unpublish, status: "draft", id: "passkeyPublishedId" },
  ] as const)(
    "accepts concurrent duplicate $transition calls on one ID",
    async ({ mutation, status, id }) => {
      const f = await fixture();
      const listingId = f[id];
      const args = { listingId, sessionToken: await signSession(PASSKEY_WALLET) };
      const before = await snapshotListings(f.t);
      const now = FIXED_TEST_TIME + 1_000;
      vi.setSystemTime(now);

      const results = await Promise.all([
        f.t.mutation(mutation, args),
        f.t.mutation(mutation, args),
      ]);
      expect(results).toEqual([
        { listingId, status },
        { listingId, status },
      ]);
      const after = before.map((listing) => {
        if (listing._id !== listingId) return listing;
        const { publishedAt: _publishedAt, ...record } = listing;
        return {
          ...record,
          status,
          updatedAt: now,
          ...(status === "published" ? { publishedAt: now } : {}),
        };
      });
      expect(await snapshotListings(f.t)).toStrictEqual(after);
    },
  );

  it.each([
    { field: "title", value: "  a   b  ", message: "Title must be 5 to 80 characters." },
    { field: "title", value: "a".repeat(81), message: "Title must be 5 to 80 characters." },
    {
      field: "description",
      value: " gap ",
      message: "Description must be 20 to 2,000 characters.",
    },
    {
      field: "description",
      value: "a".repeat(2001),
      message: "Description must be 20 to 2,000 characters.",
    },
  ])(
    "rejects an out-of-range stored $field when publishing a draft",
    async ({ field, value, message }) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.draftId, { [field]: value }));
      const before = await snapshotListings(f.t);

      await expect(
        f.t.mutation(publish, { sessionToken: f.ownerToken, listingId: f.draftId }),
      ).rejects.toMatchObject({ data: { code: "BAD_REQUEST", message } });
      expect(await snapshotListings(f.t)).toStrictEqual(before);
    },
  );

  it("can repeat publish or unpublish an existing published row with invalid text", async () => {
    const f = await fixture();
    const listingId = f.passkeyPublishedId;
    const args = { listingId, sessionToken: await signSession(PASSKEY_WALLET) };
    await f.t.run((ctx) => ctx.db.patch(listingId, { title: "" }));
    const before = await snapshotListings(f.t);

    vi.setSystemTime(FIXED_TEST_TIME + 1_000);
    await expect(f.t.mutation(publish, args)).resolves.toEqual({ listingId, status: "published" });
    expect(await snapshotListings(f.t)).toStrictEqual(before);
    await expect(f.t.mutation(unpublish, args)).resolves.toEqual({ listingId, status: "draft" });
    expect(await f.t.run((ctx) => ctx.db.get(listingId))).toMatchObject({
      status: "draft",
      title: "",
    });
  });

  describe.each([
    { operation: "publish", mutation: publish },
    { operation: "unpublish", mutation: unpublish },
  ])("$operation", ({ mutation }) => {
    it("rejects invalid sessions before inspecting listing status or ownership", async () => {
      const f = await fixture();
      const invalidSessions = [
        {},
        { sessionToken: " " },
        { sessionToken: "malformed-token" },
        { sessionToken: await signSession(PASSKEY_WALLET, Date.now() - 1) },
        {
          sessionToken: await signSession(
            PASSKEY_WALLET,
            Date.now() + 1_000,
            "wrong-test-session-secret-long-enough",
          ),
        },
        { sessionToken: await signSession(wallet("G", "Z")) },
      ];
      const before = await snapshotListings(f.t);

      for (const session of invalidSessions) {
        for (const listingId of [f.passkeyDraftId, f.passkeyPublishedId, f.missingId]) {
          await expect(f.t.mutation(mutation, { ...session, listingId })).rejects.toMatchObject({
            data: { code: "FORBIDDEN", message: "A valid Highrable session is required." },
          });
          expect(await snapshotListings(f.t)).toStrictEqual(before);
        }
      }
    });

    it("returns the same NOT_FOUND for a missing ID or another owner's row in either state", async () => {
      const f = await fixture();
      const before = await snapshotListings(f.t);

      for (const listingId of [f.missingId, f.passkeyDraftId, f.passkeyPublishedId]) {
        await expect(
          f.t.mutation(mutation, { sessionToken: f.ownerToken, listingId }),
        ).rejects.toMatchObject({
          data: { code: "NOT_FOUND", message: "Service listing not found." },
        });
        expect(await snapshotListings(f.t)).toStrictEqual(before);
      }
    });

    it("rejects malformed arguments without changing stored rows", async () => {
      const f = await fixture();
      const before = await snapshotListings(f.t);
      const args = { sessionToken: f.ownerToken, listingId: f.draftId };

      for (const invalidArgs of [
        { sessionToken: f.ownerToken },
        { ...args, listingId: "malformed" },
        { ...args, listingId: f.ownerId },
        { ...args, sessionToken: 42 },
        { ...args, ownerId: f.ownerId },
        { ...args, publishedAt: Date.now() },
      ]) {
        await expect(f.t.mutation(mutation, invalidArgs as never)).rejects.toThrow();
        expect(await snapshotListings(f.t)).toStrictEqual(before);
      }
    });
  });
});
