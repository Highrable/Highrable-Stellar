import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Id } from "../../convex/_generated/dataModel";
import type { TServiceListingCategory } from "../../convex/service_listings/schema";
import type { FunctionArgs, FunctionReturnType } from "convex/server";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { FIXED_TEST_TIME } from "../setup";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const { listPublishedListings } = api.service_listings;
type TDiscoveryArgs = FunctionArgs<typeof listPublishedListings>;
type TDiscoveryResult = FunctionReturnType<typeof listPublishedListings>;

const OWNER_WALLET = wallet("G", "A");

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      walletAddress: OWNER_WALLET,
      createdAt: 1,
    });

    const insert = (
      title: string,
      category: TServiceListingCategory,
      status: "draft" | "published",
      publishedAt?: number,
      description = `${title} service description for discovery tests.`,
    ) =>
      ctx.db.insert("serviceListings", {
        ownerId,
        title,
        description,
        category,
        status,
        ...(publishedAt === undefined ? {} : { publishedAt }),
        createdAt: publishedAt ?? 1,
        updatedAt: publishedAt ?? 1,
      });

    return {
      ownerId,
      contractReview: await insert("Stellar Contract Review", "development", "published", 100),
      designSystem: await insert("Stellar Design System", "design", "published", 200),
      brandDesign: await insert("Stellar Brand Design", "design", "published", 300),
      writingGuide: await insert("Contract Writing Guide", "writing", "published", 400),
      designAudit: await insert("Fast Design Audit", "design", "published", 500),
      interfaceDesign: await insert("Stellar Interface Design", "design", "published", 600),
      draft: await insert("Stellar Logo Design", "design", "draft"),
      descriptionOnly: await insert(
        "Rapid Prototyping",
        "development",
        "published",
        700,
        "A Stellar contract service that only matches in its description.",
      ),
      publishMe: await insert("New Published Service", "marketing", "draft"),
    };
  });

  return { t, ...seeded, sessionToken: await signSession(OWNER_WALLET) };
}

async function queryPage(
  t: Awaited<ReturnType<typeof fixture>>["t"],
  args: Omit<TDiscoveryArgs, "paginationOpts">,
  cursor: string | null = null,
  numItems = 2,
): Promise<TDiscoveryResult> {
  return await t.query(listPublishedListings, {
    ...args,
    paginationOpts: { cursor, numItems },
  });
}

async function collectPages(
  t: Awaited<ReturnType<typeof fixture>>["t"],
  args: Omit<TDiscoveryArgs, "paginationOpts">,
  numItems = 2,
) {
  const pages: TDiscoveryResult[] = [];
  let cursor: string | null = null;

  for (let pageNumber = 0; pageNumber < 20; pageNumber += 1) {
    const result = await queryPage(t, args, cursor, numItems);
    pages.push(result);
    if (result.isDone) return pages;
    cursor = result.continueCursor;
  }

  throw new Error("Discovery pagination did not finish within 20 pages.");
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C11 public service discovery", () => {
  it("browses anonymously newest first across cursor pages with a public-only projection", async () => {
    const f = await fixture();
    const expectedIds = [
      f.descriptionOnly,
      f.interfaceDesign,
      f.designAudit,
      f.writingGuide,
      f.brandDesign,
      f.designSystem,
      f.contractReview,
    ];

    const firstPage = await queryPage(f.t, {}, null, 2);
    const secondPage = await queryPage(f.t, {}, firstPage.continueCursor, 2);
    const thirdPage = await queryPage(f.t, {}, secondPage.continueCursor, 2);
    const fourthPage = await queryPage(f.t, {}, thirdPage.continueCursor, 2);

    expect(firstPage.page.map(({ _id }) => _id)).toEqual(expectedIds.slice(0, 2));
    expect(secondPage.page.map(({ _id }) => _id)).toEqual(expectedIds.slice(2, 4));
    expect(thirdPage.page.map(({ _id }) => _id)).toEqual(expectedIds.slice(4, 6));
    expect(fourthPage.page.map(({ _id }) => _id)).toEqual(expectedIds.slice(6));
    expect(firstPage.isDone).toBe(false);
    expect(secondPage.isDone).toBe(false);
    expect(thirdPage.isDone).toBe(false);
    expect(fourthPage.isDone).toBe(true);
    expect(firstPage.continueCursor).not.toBeNull();
    expect(secondPage.continueCursor).not.toBe(firstPage.continueCursor);
    expect(firstPage.page[0]).toEqual({
      _id: f.descriptionOnly,
      title: "Rapid Prototyping",
      category: "development",
      publishedAt: 700,
    });
    expect(Object.keys(firstPage.page[0]!).sort()).toEqual([
      "_id",
      "category",
      "publishedAt",
      "title",
    ]);
  });

  it("filters browse results by category", async () => {
    const f = await fixture();
    const pages = await collectPages(f.t, { category: "design" }, 2);
    const ids = pages.flatMap(({ page }) => page.map(({ _id }) => _id));

    expect(ids).toEqual([f.interfaceDesign, f.designAudit, f.brandDesign, f.designSystem]);
    expect(pages.every(({ page }) => page.every(({ category }) => category === "design"))).toBe(
      true,
    );
  });

  it("omits publishedAt when a published row has no publication timestamp", async () => {
    const f = await fixture();
    const legacyId = await f.t.run((ctx) =>
      ctx.db.insert("serviceListings", {
        ownerId: f.ownerId,
        title: "Legacy Published Listing",
        description: "A published listing created without the optional timestamp.",
        category: "other",
        status: "published",
        createdAt: 1,
        updatedAt: 1,
      }),
    );

    const result = await queryPage(f.t, { category: "other" }, null, 1);

    expect(result.page).toEqual([
      { _id: legacyId, title: "Legacy Published Listing", category: "other" },
    ]);
  });

  it("searches titles only and paginates while preserving indexed results", async () => {
    const f = await fixture();
    const pages = await collectPages(f.t, { search: "  stellar  " }, 2);
    const ids = pages.flatMap(({ page }) => page.map(({ _id }) => _id));

    expect(ids).toHaveLength(4);
    expect(ids).toEqual(
      expect.arrayContaining([f.interfaceDesign, f.brandDesign, f.designSystem, f.contractReview]),
    );
    expect(ids).not.toContain(f.descriptionOnly);
    expect(ids).not.toContain(f.draft);
    expect(pages.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("combines title search and category filtering across pages", async () => {
    const f = await fixture();
    const pages = await collectPages(f.t, { search: "design", category: "design" }, 1);
    const ids = pages.flatMap(({ page }) => page.map(({ _id }) => _id));

    expect(ids).toHaveLength(4);
    expect(ids).toEqual(
      expect.arrayContaining([f.interfaceDesign, f.designAudit, f.brandDesign, f.designSystem]),
    );
    expect(pages.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("treats blank search as browse and returns an empty page for no matches", async () => {
    const f = await fixture();
    const browse = await queryPage(f.t, {}, null, 50);
    const blankSearch = await queryPage(f.t, { search: "  \n  " }, null, 50);
    const noMatches = await queryPage(f.t, { search: "quantum" }, null, 2);

    expect(blankSearch).toEqual(browse);
    expect(noMatches.page).toEqual([]);
    expect(noMatches.isDone).toBe(true);
  });

  it("reflects owner publish, unpublish, and republish for the same listing ID", async () => {
    const f = await fixture();
    const listingId: Id<"serviceListings"> = f.publishMe;
    const initial = await queryPage(f.t, {}, null, 50);
    expect(initial.page.some(({ _id }) => _id === listingId)).toBe(false);

    vi.setSystemTime(FIXED_TEST_TIME + 1_000);
    await f.t.mutation(api.service_listings.publishOwnedServiceListing, {
      sessionToken: f.sessionToken,
      listingId,
    });
    const published = await queryPage(f.t, {}, null, 50);
    expect(published.page[0]).toMatchObject({ _id: listingId, title: "New Published Service" });

    await f.t.mutation(api.service_listings.unpublishOwnedServiceListing, {
      sessionToken: f.sessionToken,
      listingId,
    });
    expect((await queryPage(f.t, {}, null, 50)).page.some(({ _id }) => _id === listingId)).toBe(
      false,
    );

    vi.setSystemTime(FIXED_TEST_TIME + 2_000);
    await f.t.mutation(api.service_listings.publishOwnedServiceListing, {
      sessionToken: f.sessionToken,
      listingId,
    });
    expect((await queryPage(f.t, {}, null, 50)).page[0]).toMatchObject({ _id: listingId });
  });

  it("rejects invalid categories and page sizes outside 1 through 50", async () => {
    const f = await fixture();

    await expect(
      f.t.query(listPublishedListings, {
        category: "consulting" as never,
        paginationOpts: { cursor: null, numItems: 10 },
      }),
    ).rejects.toThrow();

    for (const numItems of [0, -1, 1.5, 51]) {
      await expect(queryPage(f.t, {}, null, numItems)).rejects.toMatchObject({
        data: {
          code: "BAD_REQUEST",
          message: "Page size must be a positive integer of 50 or less.",
        },
      });
    }
  });
});
