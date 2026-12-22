import { convexTest } from "convex-test";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { api } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import { modules } from "../convexModules";
import { readPaymentSnapshot, seedFundedJob } from "../fixtures/funded-job";
import { SESSION_SECRET, signSession, wallet } from "../service-listings/sessions";
import { FIXED_TEST_TIME } from "../setup";

const EXTERNAL_CLIENT = wallet("G", "A");
const PASSKEY_FREELANCER = wallet("C", "B");
const UNRELATED_WALLET = wallet("G", "C");

async function fixture() {
  const t = convexTest(schema, modules);
  const seeded = await t.run(async (ctx) => {
    const fundedJob = await seedFundedJob(ctx, {
      client: {
        walletAddress: EXTERNAL_CLIENT,
        walletType: "external_wallet",
        name: "Ada Client",
        createdAt: 1,
      },
      freelancer: {
        walletAddress: PASSKEY_FREELANCER,
        walletType: "passkey_smart_account",
        name: "Ben Designer",
        createdAt: 2,
      },
    });
    const unrelatedId = await ctx.db.insert("users", {
      walletAddress: UNRELATED_WALLET,
      walletType: "external_wallet",
      name: "Cara Engineer",
      createdAt: 3,
    });
    return { ...fundedJob, unrelatedId };
  });

  return {
    t,
    ...seeded,
    clientToken: await signSession(EXTERNAL_CLIENT),
    freelancerToken: await signSession(PASSKEY_FREELANCER),
    unrelatedToken: await signSession(UNRELATED_WALLET),
  };
}

beforeEach(() => {
  vi.stubEnv("NEWSFEED_SESSION_SECRET", SESSION_SECRET);
});

describe("C04 mixed-wallet work thread", () => {
  it("shares a funded job thread between signed external-wallet and passkey participants", async () => {
    const f = await fixture();
    const paymentBefore = await f.t.run(readPaymentSnapshot);
    expect(paymentBefore.escrows).toHaveLength(1);
    expect(paymentBefore.transactions).toHaveLength(1);

    const conversationId = await f.t.mutation(api.conversations.getOrCreateConversationForParent, {
      parentType: "job",
      parentId: f.jobId,
      sessionToken: f.clientToken,
    });
    await expect(
      f.t.mutation(api.conversations.getOrCreateConversationForParent, {
        parentType: "job",
        parentId: f.jobId,
        sessionToken: f.freelancerToken,
      }),
    ).resolves.toBe(conversationId);

    const conversation = await f.t.run((ctx) => ctx.db.get(conversationId));
    expect(conversation).toMatchObject({
      parentType: "job",
      parentId: f.jobId,
      clientWallet: EXTERNAL_CLIENT,
      freelancerWallet: PASSKEY_FREELANCER,
      participantWallets: [EXTERNAL_CLIENT, PASSKEY_FREELANCER].sort(),
      status: "active",
    });

    const clientMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.clientToken,
      body: "I funded the job and shared the project brief.",
      attachmentIds: [],
    });
    const freelancerMessageId = await f.t.mutation(api.conversations.sendMessage, {
      conversationId,
      sessionToken: f.freelancerToken,
      body: "I reviewed the brief and will get started.",
      attachmentIds: [],
    });

    const storedMessages = await f.t.run(async (ctx) => [
      await ctx.db.get(clientMessageId),
      await ctx.db.get(freelancerMessageId),
    ]);
    expect(storedMessages).toEqual([
      expect.objectContaining({
        parentType: "job",
        parentId: f.jobId,
        senderWallet: EXTERNAL_CLIENT,
        senderWalletType: "external_wallet",
        senderRole: "client",
        body: "I funded the job and shared the project brief.",
      }),
      expect.objectContaining({
        parentType: "job",
        parentId: f.jobId,
        senderWallet: PASSKEY_FREELANCER,
        senderWalletType: "passkey_smart_account",
        senderRole: "freelancer",
        body: "I reviewed the brief and will get started.",
      }),
    ]);

    for (const sessionToken of [f.clientToken, f.freelancerToken]) {
      await expect(
        f.t.query(api.conversations.getMessagesForConversation, {
          conversationId,
          sessionToken,
        }),
      ).resolves.toEqual([
        expect.objectContaining({ _id: clientMessageId, senderRole: "client" }),
        expect.objectContaining({ _id: freelancerMessageId, senderRole: "freelancer" }),
      ]);
    }

    const stateBeforeDeniedCalls = await f.t.run(async (ctx) => ({
      conversations: await ctx.db.query("conversations").collect(),
      messages: await ctx.db.query("messages").collect(),
    }));
    const expiredToken = await signSession(PASSKEY_FREELANCER, FIXED_TEST_TIME - 1);

    await expect(
      f.t.query(api.conversations.getConversation, {
        conversationId,
        sessionToken: f.unrelatedToken,
      }),
    ).rejects.toThrow();
    await expect(
      f.t.query(api.conversations.getMessagesForConversation, {
        conversationId,
        sessionToken: f.unrelatedToken,
      }),
    ).rejects.toThrow();
    await expect(
      f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: f.unrelatedToken,
        body: "This must not be stored.",
        attachmentIds: [],
      }),
    ).rejects.toThrow();
    await expect(
      f.t.mutation(api.conversations.sendMessage, {
        conversationId,
        sessionToken: expiredToken,
        body: "An expired session must not send.",
        attachmentIds: [],
      }),
    ).rejects.toThrow();

    await expect(
      f.t.run(async (ctx) => ({
        conversations: await ctx.db.query("conversations").collect(),
        messages: await ctx.db.query("messages").collect(),
      })),
    ).resolves.toStrictEqual(stateBeforeDeniedCalls);
    await expect(f.t.run(readPaymentSnapshot)).resolves.toStrictEqual(paymentBefore);
  });
});
