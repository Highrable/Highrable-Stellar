import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const INQUIRY_STATUSES = ["open", "offer_sent", "accepted", "closed"] as const;

const WALLETS = {
  externalClient: wallet("G", "A"),
  passkeyClient: wallet("C", "B"),
  externalFreelancer: wallet("G", "C"),
  passkeyFreelancer: wallet("C", "D"),
} as const;

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    await ctx.db.insert("users", {
      walletAddress: WALLETS.externalClient,
      walletType: "external_wallet",
      onboardingCompletedAt: 100,
      createdAt: 1,
    });
    await ctx.db.insert("users", {
      walletAddress: WALLETS.passkeyClient,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 200,
      createdAt: 2,
    });
    const externalFreelancerId = await ctx.db.insert("users", {
      walletAddress: WALLETS.externalFreelancer,
      walletType: "external_wallet",
      onboardingCompletedAt: 300,
      createdAt: 3,
    });
    const passkeyFreelancerId = await ctx.db.insert("users", {
      walletAddress: WALLETS.passkeyFreelancer,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 400,
      createdAt: 4,
    });

    const listingFields = {
      title: "Authorization lifecycle listing",
      description: "A published service for inquiry authorization tests.",
      category: "development" as const,
      status: "published" as const,
      publishedAt: 500,
      createdAt: 500,
      updatedAt: 500,
    };
    const externalFreelancerListingId = await ctx.db.insert("serviceListings", {
      ...listingFields,
      ownerId: externalFreelancerId,
    });
    const passkeyFreelancerListingId = await ctx.db.insert("serviceListings", {
      ...listingFields,
      ownerId: passkeyFreelancerId,
    });

    return {
      listingIds: {
        externalFreelancer: externalFreelancerListingId,
        passkeyFreelancer: passkeyFreelancerListingId,
      },
    };
  });

  return {
    t,
    ...seeded,
    tokens: {
      externalClient: await signSession(WALLETS.externalClient),
      passkeyClient: await signSession(WALLETS.passkeyClient),
      externalFreelancer: await signSession(WALLETS.externalFreelancer),
      passkeyFreelancer: await signSession(WALLETS.passkeyFreelancer),
    },
  };
}

type Fixture = Awaited<ReturnType<typeof fixture>>;

async function snapshot(f: Fixture) {
  return await f.t.run(async (ctx) => ({
    inquiries: await ctx.db.query("serviceInquiries").collect(),
    conversations: await ctx.db.query("conversations").collect(),
    memberships: await ctx.db.query("conversationParticipants").collect(),
  }));
}

async function expectCode(
  request: Promise<unknown>,
  code: "FORBIDDEN" | "NOT_FOUND" | "BAD_REQUEST",
) {
  await expect(request).rejects.toMatchObject({ data: { code } });
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C15 private service inquiry authorization and lifecycle", () => {
  it.each([
    {
      assignment: "external-wallet client and passkey freelancer",
      client: "externalClient",
      freelancer: "passkeyFreelancer",
      listingOwner: "passkeyFreelancer",
    },
    {
      assignment: "passkey client and external-wallet freelancer",
      client: "passkeyClient",
      freelancer: "externalFreelancer",
      listingOwner: "externalFreelancer",
    },
  ] as const)("runs request through repeat close with an $assignment", async (assignment) => {
    const f = await fixture();
    const listingId = f.listingIds[assignment.listingOwner];
    const clientToken = f.tokens[assignment.client];
    const freelancerToken = f.tokens[assignment.freelancer];

    const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: clientToken,
      listingId,
    });

    const expectedDetail = (role: "client" | "freelancer", status: "open" | "closed") => ({
      role,
      status,
      listingTitle: "Authorization lifecycle listing",
    });
    for (const [sessionToken, role] of [
      [clientToken, "client"],
      [freelancerToken, "freelancer"],
    ] as const) {
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, { inquiryId, sessionToken }),
      ).resolves.toStrictEqual(expectedDetail(role, "open"));
    }

    const conversation = await f.t.query(api.conversations.getConversationByParent, {
      parentType: "service_inquiry",
      parentId: inquiryId,
      sessionToken: freelancerToken,
    });
    expect(conversation).not.toBeNull();
    expect(conversation).toMatchObject({
      parentType: "service_inquiry",
      parentId: inquiryId,
      status: "active",
    });

    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId,
        sessionToken: clientToken,
      }),
    ).resolves.toStrictEqual({ inquiryId, status: "closed" });
    expect(await f.t.run((ctx) => ctx.db.get(inquiryId))).toMatchObject({ status: "closed" });
    expect(await f.t.run((ctx) => ctx.db.get(conversation!._id))).toMatchObject({
      status: "locked",
    });

    for (const [sessionToken, role] of [
      [clientToken, "client"],
      [freelancerToken, "freelancer"],
    ] as const) {
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, { inquiryId, sessionToken }),
      ).resolves.toStrictEqual(expectedDetail(role, "closed"));
    }

    const beforeRepeatClose = await snapshot(f);
    await expect(
      f.t.mutation(api.service_inquiries.closeServiceInquiry, {
        inquiryId,
        sessionToken: freelancerToken,
      }),
    ).resolves.toStrictEqual({ inquiryId, status: "closed" });
    expect(await snapshot(f)).toStrictEqual(beforeRepeatClose);
  });

  it.each(INQUIRY_STATUSES)(
    "isolates same-listing inquiries and verifies session authorization while status is %s",
    async (status) => {
      const f = await fixture();
      const listingId = f.listingIds.passkeyFreelancer;
      const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.tokens.externalClient,
        listingId,
      });
      const separateInquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.tokens.passkeyClient,
        listingId,
      });
      expect(separateInquiryId).not.toBe(inquiryId);
      if (status !== "open") {
        await f.t.run((ctx) => ctx.db.patch(inquiryId, { status }));
      }

      for (const [sessionToken, role] of [
        [f.tokens.externalClient, "client"],
        [f.tokens.passkeyFreelancer, "freelancer"],
      ] as const) {
        await expect(
          f.t.action(api.service_inquiries.getServiceInquiryDetail, { inquiryId, sessionToken }),
        ).resolves.toStrictEqual({
          role,
          status,
          listingTitle: "Authorization lifecycle listing",
        });
      }
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId: separateInquiryId,
          sessionToken: f.tokens.passkeyClient,
        }),
      ).resolves.toStrictEqual({
        role: "client",
        status: "open",
        listingTitle: "Authorization lifecycle listing",
      });
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId,
          sessionToken: f.tokens.passkeyClient,
        }),
      ).resolves.toBeNull();
      await expect(
        f.t.mutation(api.service_inquiries.closeServiceInquiry, {
          inquiryId,
          sessionToken: f.tokens.passkeyClient,
        }),
      ).rejects.toMatchObject({
        data: { code: "NOT_FOUND", message: "Service inquiry not found." },
      });

      const invalidToken = "invalid-session-token";
      const expiredToken = await signSession(WALLETS.externalClient, Date.now() - 1);
      for (const sessionToken of [invalidToken, expiredToken]) {
        await expectCode(
          f.t.action(api.service_inquiries.getServiceInquiryDetail, { inquiryId, sessionToken }),
          "FORBIDDEN",
        );
        await expectCode(
          f.t.mutation(api.service_inquiries.closeServiceInquiry, { inquiryId, sessionToken }),
          "FORBIDDEN",
        );
      }

      if (status === "offer_sent" || status === "accepted") {
        const beforeRejectedClose = await snapshot(f);
        for (const sessionToken of [f.tokens.externalClient, f.tokens.passkeyFreelancer]) {
          await expectCode(
            f.t.mutation(api.service_inquiries.closeServiceInquiry, { inquiryId, sessionToken }),
            "BAD_REQUEST",
          );
          expect(await snapshot(f)).toStrictEqual(beforeRejectedClose);
        }
      }
    },
  );

  it("preserves both same-listing inquiry threads after invalid, expired, and unpublished replays", async () => {
    const f = await fixture();
    const listingId = f.listingIds.passkeyFreelancer;
    const inquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.tokens.externalClient,
      listingId,
    });
    const separateInquiryId = await f.t.mutation(api.service_listings.requestServiceListing, {
      sessionToken: f.tokens.passkeyClient,
      listingId,
    });
    await f.t.mutation(api.service_inquiries.closeServiceInquiry, {
      inquiryId,
      sessionToken: f.tokens.passkeyFreelancer,
    });

    const beforeInvalidReplays = await snapshot(f);
    for (const sessionToken of [
      "invalid-session-token",
      await signSession(WALLETS.externalClient, Date.now() - 1),
    ]) {
      await expectCode(
        f.t.mutation(api.service_listings.requestServiceListing, { sessionToken, listingId }),
        "FORBIDDEN",
      );
      expect(await snapshot(f)).toStrictEqual(beforeInvalidReplays);
    }

    await f.t.mutation(api.service_listings.unpublishOwnedServiceListing, {
      sessionToken: f.tokens.passkeyFreelancer,
      listingId,
    });
    const beforeUnavailableReplay = await snapshot(f);
    await expectCode(
      f.t.mutation(api.service_listings.requestServiceListing, {
        sessionToken: f.tokens.externalClient,
        listingId,
      }),
      "NOT_FOUND",
    );
    expect(await snapshot(f)).toStrictEqual(beforeUnavailableReplay);

    expect(beforeUnavailableReplay.inquiries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ _id: inquiryId, status: "closed" }),
        expect.objectContaining({ _id: separateInquiryId, status: "open" }),
      ]),
    );
    expect(beforeUnavailableReplay.conversations).toHaveLength(2);
    expect(beforeUnavailableReplay.memberships).toHaveLength(4);
  });
});
