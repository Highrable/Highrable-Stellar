import type { MutationCtx, QueryCtx } from "../../convex/_generated/server";
import type { TWalletType } from "../../convex/users/schema";

export type FundedJobParticipant = {
  walletAddress: string;
  walletType: TWalletType;
  createdAt: number;
  name?: string;
};

export async function seedFundedJob(
  ctx: MutationCtx,
  input: { client: FundedJobParticipant; freelancer: FundedJobParticipant },
) {
  const clientId = await ctx.db.insert("users", {
    walletAddress: input.client.walletAddress,
    walletType: input.client.walletType,
    ...(input.client.name ? { name: input.client.name } : {}),
    createdAt: input.client.createdAt,
  });
  const freelancerId = await ctx.db.insert("users", {
    walletAddress: input.freelancer.walletAddress,
    walletType: input.freelancer.walletType,
    ...(input.freelancer.name ? { name: input.freelancer.name } : {}),
    createdAt: input.freelancer.createdAt,
  });
  const jobId = await ctx.db.insert("jobs", {
    title: "Existing funded job",
    description: "A separate job keeps the payment boundary regression grounded.",
    budget: 500,
    asset: "USDC",
    jobType: "micro_gig",
    totalBudget: 500,
    clientWallet: input.client.walletAddress,
    selectedFreelancerWallet: input.freelancer.walletAddress,
    status: "funded",
    jobHash: "existing-funded-job-hash",
    createdAt: 1,
    updatedAt: 1,
  });
  const escrowId = await ctx.db.insert("escrows", {
    jobId,
    escrowId: "existing-funded-escrow",
    clientWallet: input.client.walletAddress,
    freelancerWallet: input.freelancer.walletAddress,
    amount: 500,
    asset: "USDC",
    status: "funded",
    createTxHash: "existing-create-hash",
    fundTxHash: "existing-fund-hash",
    createdAt: 1,
    updatedAt: 1,
  });
  await ctx.db.insert("transactions", {
    walletAddress: input.client.walletAddress,
    walletType: input.client.walletType,
    transactionHash: "existing-fund-hash",
    type: "fund_escrow",
    txHash: "existing-fund-hash",
    escrowId: "existing-funded-escrow",
    jobId,
    amount: "500",
    asset: "USDC",
    status: "success",
    createdAt: 1,
  });

  return { clientId, freelancerId, escrowId, jobId };
}

export async function readPaymentSnapshot(ctx: QueryCtx) {
  return {
    escrows: await ctx.db.query("escrows").collect(),
    transactions: await ctx.db.query("transactions").collect(),
  };
}
