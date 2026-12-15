import { describe, expect, it } from "vitest";

import type { TConvexDoc } from "@repo/convex-client";

import { getEscrowActionGuard } from "./escrow-action-guards";

const job = {
  _id: "jobs:workflow",
  _creationTime: 1,
  title: "Quick job",
  description: "A small project",
  budget: 10,
  asset: "asset",
  clientWallet: "GCLIENT",
  selectedFreelancerWallet: "GFREELANCER",
  status: "funded",
  jobHash: "hash",
  createdAt: 1,
} as unknown as TConvexDoc<"jobs">;

const escrow = {
  _id: "escrows:workflow",
  _creationTime: 1,
  jobId: job._id,
  escrowId: "1",
  clientWallet: "GCLIENT",
  freelancerWallet: "GFREELANCER",
  amount: 10,
  asset: "asset",
  status: "funded",
  createdAt: 1,
  updatedAt: 1,
} as unknown as TConvexDoc<"escrows">;

const connectedWallet = {
  isConnected: true,
  isOnConfiguredNetwork: true,
  isFunded: null,
  walletType: "external_wallet" as const,
};

describe("quick job escrow action guards", () => {
  it("allows the selected freelancer to submit funded work and blocks other roles", () => {
    const selectedFreelancer = getEscrowActionGuard({
      action: "submit_work",
      role: "selectedFreelancer",
      job,
      escrow,
      wallet: connectedWallet,
    });
    const client = getEscrowActionGuard({
      action: "submit_work",
      role: "client",
      job,
      escrow,
      wallet: connectedWallet,
    });

    expect(selectedFreelancer.canAct).toBe(true);
    expect(client.canAct).toBe(false);
    expect(client.reason).toMatch(/only the selected freelancer/i);
  });

  it("keeps release limited to the connected client and blocks disconnected wallets", () => {
    const submittedEscrow = { ...escrow, status: "submitted" } as TConvexDoc<"escrows">;
    const client = getEscrowActionGuard({
      action: "release_payment",
      role: "client",
      job,
      escrow: submittedEscrow,
      wallet: connectedWallet,
    });
    const freelancer = getEscrowActionGuard({
      action: "release_payment",
      role: "selectedFreelancer",
      job,
      escrow: submittedEscrow,
      wallet: connectedWallet,
    });
    const disconnected = getEscrowActionGuard({
      action: "release_payment",
      role: "client",
      job,
      escrow: submittedEscrow,
      wallet: { ...connectedWallet, isConnected: false },
    });

    expect(client.canAct).toBe(true);
    expect(freelancer.canAct).toBe(false);
    expect(disconnected.canAct).toBe(false);
    expect(disconnected.reason).toMatch(/connect a stellar wallet/i);
  });

  it("does not grant other viewers dispute actions", () => {
    const otherViewer = getEscrowActionGuard({
      action: "mark_disputed",
      role: "other",
      job,
      escrow,
      wallet: connectedWallet,
    });

    expect(otherViewer.canAct).toBe(false);
    expect(otherViewer.reason).toMatch(/only the client or the chosen freelancer/i);
  });
});
