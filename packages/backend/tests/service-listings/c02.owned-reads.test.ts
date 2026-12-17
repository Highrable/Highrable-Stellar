import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Id } from "../../convex/_generated/dataModel";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";

const SESSION_SECRET = "service-listings-c02-session-secret-long-enough";
const wallet = (prefix: "G" | "C", letter: string) => prefix + letter.repeat(55);

function encode(value: Uint8Array): string {
  return btoa(String.fromCharCode(...value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function signSession(
  address: string,
  expiresAt = Date.now() + 15 * 60_000,
  key = SESSION_SECRET,
): Promise<string> {
  const payload = encode(
    new TextEncoder().encode(
      JSON.stringify({ sub: address, exp: expiresAt, aud: "highrable-social" }),
    ),
  );
  const hmac = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", hmac, new TextEncoder().encode(payload)),
  );
  return `${payload}.${encode(signature)}`;
}

async function fixture() {
  const t = convexTest(schema, modules);
  const users = await t.run(async (ctx) => {
    const ownerWallet = wallet("G", "A");
    const secondOwnerWallet = wallet("C", "B");
    const emptyOwnerWallet = wallet("G", "C");
    const ownerId = await ctx.db.insert("users", {
      walletAddress: ownerWallet,
      createdAt: Date.now(),
    });
    const secondOwnerId = await ctx.db.insert("users", {
      walletAddress: secondOwnerWallet,
      createdAt: Date.now(),
      walletType: "passkey_smart_account",
    });
    const emptyOwnerId = await ctx.db.insert("users", {
      walletAddress: emptyOwnerWallet,
      createdAt: Date.now(),
    });
    const firstListingId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "First draft",
      description: "Draft description",
      category: "development",
      status: "draft",
      createdAt: 100,
      updatedAt: 100,
    });
    const otherListingId = await ctx.db.insert("serviceListings", {
      ownerId: secondOwnerId,
      title: "Second owner's published listing",
      description: "Second owner description",
      category: "design",
      status: "published",
      publishedAt: 200,
      createdAt: 200,
      updatedAt: 200,
    });
    const latestListingId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Latest published",
      description: "Published description",
      category: "writing",
      status: "published",
      publishedAt: 300,
      createdAt: 300,
      updatedAt: 300,
    });
    const missingListingId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Removed listing",
      description: "No longer available",
      category: "other",
      status: "draft",
      createdAt: 400,
      updatedAt: 400,
    });
    await ctx.db.delete(missingListingId);
    return {
      ownerWallet,
      secondOwnerWallet,
      emptyOwnerWallet,
      ownerId,
      secondOwnerId,
      emptyOwnerId,
      firstListingId,
      otherListingId,
      latestListingId,
      missingListingId,
    };
  });

  return {
    t,
    ...users,
    ownerToken: await signSession(users.ownerWallet),
    secondOwnerToken: await signSession(users.secondOwnerWallet),
    emptyOwnerToken: await signSession(users.emptyOwnerWallet),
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

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C02 verified owner service-listing reads", () => {
  it("lists draft and published rows newest first and continues from its cursor", async () => {
    const f = await fixture();
    const firstPage = await f.t.action(api.service_listings.listOwnedListings, {
      sessionToken: f.ownerToken,
      paginationOpts: { cursor: null, numItems: 1 },
    });

    expect(firstPage.page.map((listing) => listing._id)).toEqual([f.latestListingId]);
    expect(firstPage.isDone).toBe(false);

    const secondPage = await f.t.action(api.service_listings.listOwnedListings, {
      sessionToken: f.ownerToken,
      paginationOpts: { cursor: firstPage.continueCursor, numItems: 1 },
    });
    expect(secondPage.page.map((listing) => listing._id)).toEqual([f.firstListingId]);
    expect(secondPage.isDone).toBe(true);

    const allRows = await f.t.action(api.service_listings.listOwnedListings, {
      sessionToken: f.ownerToken,
      paginationOpts: { cursor: null, numItems: 50 },
    });
    expect(allRows.page.map((listing) => listing.status)).toEqual(["published", "draft"]);
    expect(allRows.page.map((listing) => listing.createdAt)).toEqual([300, 100]);
  });

  it("returns an empty page for an owner with no listings", async () => {
    const f = await fixture();
    await expect(
      f.t.action(api.service_listings.listOwnedListings, {
        sessionToken: f.emptyOwnerToken,
        paginationOpts: { cursor: null, numItems: 10 },
      }),
    ).resolves.toMatchObject({ page: [], isDone: true });
  });

  it("returns own draft and published detail and hides both missing and other-owned rows", async () => {
    const f = await fixture();
    const ownDraft = await f.t.action(api.service_listings.getOwnedListingForEdit, {
      sessionToken: f.ownerToken,
      listingId: f.firstListingId,
    });
    const ownPublished = await f.t.action(api.service_listings.getOwnedListingForEdit, {
      sessionToken: f.ownerToken,
      listingId: f.latestListingId,
    });
    const otherOwned = await f.t.action(api.service_listings.getOwnedListingForEdit, {
      sessionToken: f.ownerToken,
      listingId: f.otherListingId,
    });
    const missing = await f.t.action(api.service_listings.getOwnedListingForEdit, {
      sessionToken: f.ownerToken,
      listingId: f.missingListingId,
    });

    expect(ownDraft).toMatchObject({ _id: f.firstListingId, status: "draft" });
    expect(ownPublished).toMatchObject({ _id: f.latestListingId, status: "published" });
    expect(otherOwned).toBeNull();
    expect(missing).toBeNull();
  });

  it("rejects malformed arguments and page sizes outside the positive 50-row limit", async () => {
    const f = await fixture();
    for (const numItems of [0, -1, 1.5, 51]) {
      await expect(
        f.t.action(api.service_listings.listOwnedListings, {
          sessionToken: f.ownerToken,
          paginationOpts: { cursor: null, numItems },
        }),
      ).rejects.toThrow("Page size must be a positive integer of 50 or less.");
    }

    await expect(
      f.t.action(api.service_listings.listOwnedListings, {
        sessionToken: f.ownerToken,
        paginationOpts: { cursor: null, numItems: 1 },
        unexpected: true,
      } as never),
    ).rejects.toThrow();
    await expect(
      f.t.action(api.service_listings.getOwnedListingForEdit, {
        sessionToken: f.ownerToken,
        listingId: "jobs:forged" as Id<"serviceListings">,
      }),
    ).rejects.toThrow();
  });

  it("uses one generic forbidden response for forged, expired, and unresolvable sessions", async () => {
    const f = await fixture();
    const forgedToken = await signSession(
      f.ownerWallet,
      Date.now() + 60_000,
      "another-secret-with-sufficient-length",
    );
    const expiredToken = await signSession(f.ownerWallet, Date.now() - 1);
    const unresolvableToken = await signSession(wallet("G", "D"));
    const request = (sessionToken: string) =>
      f.t.action(api.service_listings.listOwnedListings, {
        sessionToken,
        paginationOpts: { cursor: null, numItems: 10 },
      });

    await expectForbidden(request(forgedToken));
    await expectForbidden(request(expiredToken));
    await expectForbidden(request(unresolvableToken));
    await expectForbidden(request(""));
    await expectForbidden(
      f.t.action(api.service_listings.listOwnedListings, {
        paginationOpts: { cursor: null, numItems: 10 },
      } as never),
    );
  });

  it("rechecks a signed session on every action call when the same token expires", async () => {
    const f = await fixture();
    const expiresAt = Date.now() + 10_000;
    const token = await signSession(f.ownerWallet, expiresAt);
    const args = {
      sessionToken: token,
      paginationOpts: { cursor: null, numItems: 10 },
    };

    await expect(f.t.action(api.service_listings.listOwnedListings, args)).resolves.toMatchObject({
      page: [{ _id: f.latestListingId }, { _id: f.firstListingId }],
    });

    const nowSpy = vi.spyOn(Date, "now").mockReturnValue(expiresAt + 1);
    try {
      await expectForbidden(f.t.action(api.service_listings.listOwnedListings, args));
    } finally {
      nowSpy.mockRestore();
    }
  });
});
