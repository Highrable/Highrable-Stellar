import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { SESSION_SECRET, signSession, wallet } from "./sessions";

const INQUIRY_STATUSES = ["open", "offer_sent", "accepted", "closed"] as const;

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const clientWallet = wallet("G", "A");
    const freelancerWallet = wallet("C", "B");
    const unrelatedWallet = wallet("G", "C");
    const clientId = await ctx.db.insert("users", {
      walletAddress: clientWallet,
      walletType: "external_wallet",
      onboardingCompletedAt: 100,
      createdAt: 1,
    });
    const freelancerId = await ctx.db.insert("users", {
      walletAddress: freelancerWallet,
      walletType: "passkey_smart_account",
      onboardingCompletedAt: 200,
      createdAt: 2,
    });
    const unrelatedId = await ctx.db.insert("users", {
      walletAddress: unrelatedWallet,
      walletType: "external_wallet",
      createdAt: 3,
    });
    const listingId = await ctx.db.insert("serviceListings", {
      ownerId: freelancerId,
      title: "Current private inquiry listing title",
      description: "A listing used to verify the private inquiry detail projection.",
      category: "development",
      status: "published",
      publishedAt: 10,
      createdAt: 5,
      updatedAt: 10,
    });
    const inquiryId = await ctx.db.insert("serviceInquiries", {
      listingId,
      clientId,
      freelancerId,
      status: "open",
    });

    return {
      clientWallet,
      freelancerWallet,
      unrelatedWallet,
      clientId,
      freelancerId,
      listingId,
      inquiryId,
    };
  });

  return {
    t,
    ...seeded,
    clientToken: await signSession(seeded.clientWallet),
    freelancerToken: await signSession(seeded.freelancerWallet),
    unrelatedToken: await signSession(seeded.unrelatedWallet),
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

describe("C05 private service inquiry detail", () => {
  it.each(INQUIRY_STATUSES)(
    "returns the exact participant projection for status %s",
    async (status) => {
      const f = await fixture();
      await f.t.run((ctx) => ctx.db.patch(f.inquiryId, { status }));

      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId: f.inquiryId,
          sessionToken: f.clientToken,
        }),
      ).resolves.toStrictEqual({
        role: "client",
        status,
        listingTitle: "Current private inquiry listing title",
      });
      await expect(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId: f.inquiryId,
          sessionToken: f.freelancerToken,
        }),
      ).resolves.toStrictEqual({
        role: "freelancer",
        status,
        listingTitle: "Current private inquiry listing title",
      });
    },
  );

  it("keeps both stored participants' access after the listing is unpublished", async () => {
    const f = await fixture();
    await f.t.run((ctx) =>
      ctx.db.patch(f.listingId, {
        title: "Current title after unpublishing",
        status: "draft",
        publishedAt: undefined,
      }),
    );

    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryDetail, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toStrictEqual({
      role: "client",
      status: "open",
      listingTitle: "Current title after unpublishing",
    });
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryDetail, {
        inquiryId: f.inquiryId,
        sessionToken: f.freelancerToken,
      }),
    ).resolves.toStrictEqual({
      role: "freelancer",
      status: "open",
      listingTitle: "Current title after unpublishing",
    });
  });

  it("returns null for unrelated users and malformed, wrong-table, or deleted inquiry IDs", async () => {
    const f = await fixture();
    const query = (inquiryId: string) =>
      f.t.action(api.service_inquiries.getServiceInquiryDetail, {
        inquiryId,
        sessionToken: f.unrelatedToken,
      });

    await expect(query(f.inquiryId)).resolves.toBeNull();
    await expect(query("malformed-inquiry-id")).resolves.toBeNull();
    await expect(query(f.listingId)).resolves.toBeNull();

    const deletedInquiryId = await f.t.run(async (ctx) => {
      const id = await ctx.db.insert("serviceInquiries", {
        listingId: f.listingId,
        clientId: f.clientId,
        freelancerId: f.freelancerId,
        status: "accepted",
      });
      await ctx.db.delete(id);
      return id;
    });
    await expect(query(deletedInquiryId)).resolves.toBeNull();
  });

  it("returns null when a participant's linked listing has been deleted", async () => {
    const f = await fixture();
    await f.t.run((ctx) => ctx.db.delete(f.listingId));

    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryDetail, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
      }),
    ).resolves.toBeNull();
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryDetail, {
        inquiryId: f.inquiryId,
        sessionToken: f.freelancerToken,
      }),
    ).resolves.toBeNull();
  });

  it("uses the generic forbidden error for absent, invalid, expired, and unresolvable sessions", async () => {
    const f = await fixture();
    const sessions = [
      {},
      { sessionToken: "" },
      { sessionToken: "invalid-token" },
      {
        sessionToken: await signSession(
          f.clientWallet,
          Date.now() + 60_000,
          "another-service-inquiry-session-secret",
        ),
      },
      { sessionToken: await signSession(f.clientWallet, Date.now() - 1) },
      { sessionToken: await signSession(wallet("C", "D")) },
    ];

    for (const session of sessions) {
      await expectForbidden(
        f.t.action(api.service_inquiries.getServiceInquiryDetail, {
          inquiryId: f.inquiryId,
          ...session,
        }),
      );
    }
  });

  it("does not create inquiry or conversation records while reading", async () => {
    const f = await fixture();
    const before = await f.t.run(async (ctx) => ({
      inquiries: await ctx.db.query("serviceInquiries").collect(),
      conversations: await ctx.db.query("conversations").collect(),
    }));

    await f.t.action(api.service_inquiries.getServiceInquiryDetail, {
      inquiryId: f.inquiryId,
      sessionToken: f.clientToken,
    });
    await f.t.action(api.service_inquiries.getServiceInquiryDetail, {
      inquiryId: f.inquiryId,
      sessionToken: f.freelancerToken,
    });

    const after = await f.t.run(async (ctx) => ({
      inquiries: await ctx.db.query("serviceInquiries").collect(),
      conversations: await ctx.db.query("conversations").collect(),
    }));
    expect(after).toStrictEqual(before);
    expect(after.inquiries).toHaveLength(1);
    expect(after.conversations).toHaveLength(0);
  });

  it("rejects unexpected arguments and validates inquiry IDs as strings", async () => {
    const f = await fixture();
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryDetail, {
        inquiryId: f.inquiryId,
        sessionToken: f.clientToken,
        extra: true,
      } as never),
    ).rejects.toThrow();
    await expect(
      f.t.action(api.service_inquiries.getServiceInquiryDetail, {
        inquiryId: 123,
        sessionToken: f.clientToken,
      } as never),
    ).rejects.toThrow();
  });
});
