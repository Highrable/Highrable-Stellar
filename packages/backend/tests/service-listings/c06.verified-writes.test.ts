import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Id } from "../../convex/_generated/dataModel";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";

const SESSION_SECRET = "service-listings-c06-session-secret-long-enough";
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
  const seeded = await t.run(async (ctx) => {
    const ownerWallet = wallet("G", "A");
    const passkeyWallet = wallet("C", "B");
    const incompleteWallet = wallet("G", "C");
    const otherWallet = wallet("C", "D");
    const ownerId = await ctx.db.insert("users", {
      walletAddress: ownerWallet,
      walletType: "external_wallet",
      onboardingCompletedAt: 10,
      createdAt: 1,
    });
    const passkeyOwnerId = await ctx.db.insert("users", {
      walletAddress: passkeyWallet,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 20,
      createdAt: 2,
    });
    await ctx.db.insert("users", {
      walletAddress: incompleteWallet,
      createdAt: 3,
    });
    const otherOwnerId = await ctx.db.insert("users", {
      walletAddress: otherWallet,
      onboardingCompletedAt: 40,
      createdAt: 4,
    });
    const draftId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Original draft",
      description: "An original description with enough characters.",
      category: "development",
      status: "draft",
      createdAt: 100,
      updatedAt: 110,
    });
    const publishedId = await ctx.db.insert("serviceListings", {
      ownerId,
      title: "Original published listing",
      description: "A published description with enough characters.",
      category: "design",
      status: "published",
      publishedAt: 120,
      createdAt: 100,
      updatedAt: 130,
    });
    const otherListingId = await ctx.db.insert("serviceListings", {
      ownerId: otherOwnerId,
      title: "Other owner's listing",
      description: "A different owner's description with enough characters.",
      category: "writing",
      status: "draft",
      createdAt: 140,
      updatedAt: 140,
    });
    return {
      ownerWallet,
      passkeyWallet,
      incompleteWallet,
      ownerId,
      passkeyOwnerId,
      draftId,
      publishedId,
      otherListingId,
    };
  });

  return {
    t,
    ...seeded,
    ownerToken: await signSession(seeded.ownerWallet),
    passkeyToken: await signSession(seeded.passkeyWallet),
    incompleteToken: await signSession(seeded.incompleteWallet),
  };
}

const VALID_FIELDS = {
  title: "A reliable contract review",
  description: "I review Stellar contracts for clarity and correctness.",
  category: "development" as const,
};

async function listingSnapshot(t: Awaited<ReturnType<typeof fixture>>["t"]) {
  return await t.run((ctx) => ctx.db.query("serviceListings").collect());
}

async function expectForbidden(request: Promise<unknown>) {
  await expect(request).rejects.toMatchObject({
    data: {
      code: "FORBIDDEN",
      message: "A valid Highrable session is required.",
    },
  });
}

async function expectNotFound(request: Promise<unknown>) {
  await expect(request).rejects.toMatchObject({
    data: { code: "NOT_FOUND", message: "Service listing not found." },
  });
}

async function expectBadRequest(request: Promise<unknown>, message: string) {
  await expect(request).rejects.toMatchObject({ data: { code: "BAD_REQUEST", message } });
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C06 verified service-listing writes", () => {
  it("creates one normalized draft per call for wallet and passkey owners and reads it through C02", async () => {
    const f = await fixture();
    const submissions = [
      {
        token: f.ownerToken,
        ownerId: f.ownerId,
        title: "  Stellar   contract\nreview ",
        description: "  First line stays.\n\nSecond line stays.  ",
        category: "design" as const,
      },
      {
        token: f.passkeyToken,
        ownerId: f.passkeyOwnerId,
        title: "Passkey listing title",
        description: "A passkey owner can create a useful service listing.",
        category: "writing" as const,
      },
    ];

    const createdIds: Id<"serviceListings">[] = [];
    for (const submission of submissions) {
      const id = await f.t.mutation(api.service_listings.createServiceListingDraft, {
        sessionToken: submission.token,
        title: submission.title,
        description: submission.description,
        category: submission.category,
      });
      createdIds.push(id);
      const stored = await f.t.run((ctx) => ctx.db.get(id));
      expect(stored).toMatchObject({
        _id: id,
        ownerId: submission.ownerId,
        title: submission.title.trim().replace(/\s+/g, " "),
        description: submission.description.trim(),
        category: submission.category,
        status: "draft",
      });
      expect(stored?.publishedAt).toBeUndefined();
      expect(stored?.createdAt).toBe(stored?.updatedAt);

      const detail = await f.t.action(api.service_listings.getOwnedListingForEdit, {
        sessionToken: submission.token,
        listingId: id,
      });
      expect(detail?._id).toBe(id);
    }

    expect(createdIds[0]).not.toBe(createdIds[1]);
    const repeatId = await f.t.mutation(api.service_listings.createServiceListingDraft, {
      sessionToken: f.ownerToken,
      ...VALID_FIELDS,
    });
    expect(repeatId).not.toBe(createdIds[0]);
  });

  it.each([
    { state: "draft", status: "draft", publishedAt: undefined },
    { state: "published", status: "published", publishedAt: 120 },
  ] as const)(
    "edits an owned $state listing while preserving lifecycle and identity fields",
    async ({ status, publishedAt }) => {
      const f = await fixture();
      const listingId = status === "draft" ? f.draftId : f.publishedId;
      const before = await f.t.run((ctx) => ctx.db.get(listingId));
      const updatedId = await f.t.mutation(api.service_listings.updateOwnedServiceListing, {
        sessionToken: f.ownerToken,
        listingId,
        title: "  Updated   listing title ",
        description: "Updated description keeps\nits line breaks intact.",
        category: "marketing",
      });
      const after = await f.t.run((ctx) => ctx.db.get(listingId));

      expect(updatedId).toBe(listingId);
      expect(after).toMatchObject({
        _id: before?._id,
        ownerId: before?.ownerId,
        createdAt: before?.createdAt,
        title: "Updated listing title",
        description: "Updated description keeps\nits line breaks intact.",
        category: "marketing",
        status,
      });
      expect(after?.publishedAt).toBe(publishedAt);
      expect(after?.updatedAt).toBeGreaterThan(before?.updatedAt ?? 0);
      expect(after?.updatedAt).toBe(Date.now());
    },
  );

  it("returns the same NOT_FOUND error for missing and other-owned listing IDs", async () => {
    const f = await fixture();
    const before = await listingSnapshot(f.t);
    const missingId = await f.t.run(async (ctx) => {
      const id = await ctx.db.insert("serviceListings", {
        ownerId: f.ownerId,
        title: "Removed listing",
        description: "A listing fixture that is deleted before it is updated.",
        category: "other",
        status: "draft",
        createdAt: 150,
        updatedAt: 150,
      });
      await ctx.db.delete(id);
      return id;
    });

    await expectNotFound(
      f.t.mutation(api.service_listings.updateOwnedServiceListing, {
        sessionToken: f.ownerToken,
        listingId: missingId,
        ...VALID_FIELDS,
      }),
    );
    await expectNotFound(
      f.t.mutation(api.service_listings.updateOwnedServiceListing, {
        sessionToken: f.ownerToken,
        listingId: f.otherListingId,
        ...VALID_FIELDS,
      }),
    );
    expect(await listingSnapshot(f.t)).toEqual(before);
  });

  it("rejects absent, blank, forged, expired, and unresolvable sessions without writes", async () => {
    const f = await fixture();
    const invalidTokens = [
      undefined,
      "   ",
      await signSession(f.ownerWallet, Date.now() + 10_000, "another-invalid-secret-long-enough"),
      await signSession(f.ownerWallet, Date.now() - 1),
      await signSession(wallet("G", "Z")),
    ];

    for (const token of invalidTokens) {
      const before = await listingSnapshot(f.t);
      const createArgs = {
        ...VALID_FIELDS,
        ...(token === undefined ? {} : { sessionToken: token }),
      };
      const updateArgs = {
        listingId: f.draftId,
        ...VALID_FIELDS,
        ...(token === undefined ? {} : { sessionToken: token }),
      };
      await expectForbidden(
        f.t.mutation(api.service_listings.createServiceListingDraft, createArgs),
      );
      await expectForbidden(
        f.t.mutation(api.service_listings.updateOwnedServiceListing, updateArgs),
      );
      expect(await listingSnapshot(f.t)).toEqual(before);
    }
  });

  it("requires completed onboarding for creation and leaves listings unchanged", async () => {
    const f = await fixture();
    const before = await listingSnapshot(f.t);
    await expectBadRequest(
      f.t.mutation(api.service_listings.createServiceListingDraft, {
        sessionToken: f.incompleteToken,
        ...VALID_FIELDS,
      }),
      "Complete onboarding before using this action.",
    );
    expect(await listingSnapshot(f.t)).toEqual(before);
  });

  it.each([
    { field: "title", value: "   " },
    { field: "title", value: "tiny" },
    { field: "title", value: "a".repeat(81) },
    { field: "description", value: "short" },
    { field: "description", value: "a".repeat(2001) },
  ] as const)(
    "rejects invalid $field text lengths without changing stored records",
    async ({ field, value }) => {
      const f = await fixture();
      const before = await listingSnapshot(f.t);
      const invalidFields = { ...VALID_FIELDS, [field]: value };
      const expectedMessage =
        field === "title"
          ? "Title must be 5 to 80 characters."
          : "Description must be 20 to 2,000 characters.";

      await expectBadRequest(
        f.t.mutation(api.service_listings.createServiceListingDraft, {
          sessionToken: f.ownerToken,
          ...invalidFields,
        }),
        expectedMessage,
      );
      await expectBadRequest(
        f.t.mutation(api.service_listings.updateOwnedServiceListing, {
          sessionToken: f.ownerToken,
          listingId: f.draftId,
          ...invalidFields,
        }),
        expectedMessage,
      );
      expect(await listingSnapshot(f.t)).toEqual(before);
    },
  );

  it("rejects invalid categories, malformed IDs, and extra ownership or lifecycle fields", async () => {
    const f = await fixture();
    const before = await listingSnapshot(f.t);

    await expect(
      f.t.mutation(api.service_listings.createServiceListingDraft, {
        sessionToken: f.ownerToken,
        ...VALID_FIELDS,
        category: "consulting",
      } as never),
    ).rejects.toThrow();
    await expect(
      f.t.mutation(api.service_listings.updateOwnedServiceListing, {
        sessionToken: f.ownerToken,
        listingId: "malformed" as Id<"serviceListings">,
        ...VALID_FIELDS,
      }),
    ).rejects.toThrow();
    await expect(
      f.t.mutation(api.service_listings.createServiceListingDraft, {
        sessionToken: f.ownerToken,
        ...VALID_FIELDS,
        ownerId: f.passkeyOwnerId,
        status: "published",
        publishedAt: Date.now(),
        createdAt: 1,
        updatedAt: 2,
      } as never),
    ).rejects.toThrow();
    await expect(
      f.t.mutation(api.service_listings.updateOwnedServiceListing, {
        sessionToken: f.ownerToken,
        listingId: f.draftId,
        ...VALID_FIELDS,
        ownerId: f.passkeyOwnerId,
        status: "published",
        publishedAt: Date.now(),
        createdAt: 1,
        updatedAt: 2,
      } as never),
    ).rejects.toThrow();

    expect(await listingSnapshot(f.t)).toEqual(before);
  });
});
