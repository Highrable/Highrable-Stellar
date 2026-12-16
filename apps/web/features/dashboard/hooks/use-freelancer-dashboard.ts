"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { api } from "@repo/convex-client";
import { useQuery } from "convex/react";

import type { TFreelancerIncomeSummary } from "@/features/dashboard/types";

export interface IFreelancerDashboardState {
  readonly summary: TFreelancerIncomeSummary | undefined;
  readonly isLoading: boolean;
  readonly isConnected: boolean;
  readonly address: string | null;
  readonly isFunded: boolean | null;
  readonly isTestnet: boolean;
}

/**
 * Hook to manage and provide data for the freelancer's financial dashboard.
 * Following strictly typed, maintainable, and reusable patterns.
 */
export function useFreelancerDashboard(enabled: boolean): IFreelancerDashboardState {
  const { walletState } = useWallet();
  const walletIdentity = useHighrableWalletIdentity();
  const { walletAddress, isConnected } = walletIdentity;

  // Strictly typed query via Convex API bindings.
  const summary = useQuery(
    api.dashboard.queries.getFreelancerIncomeSummary,
    enabled && isConnected && walletAddress ? { freelancerWallet: walletAddress } : "skip",
  );

  const isLoading = enabled && isConnected && walletAddress != null && summary === undefined;

  return {
    summary: summary ?? undefined,
    isLoading,
    isConnected,
    address: walletAddress,
    isFunded: walletState.isFunded,
    isTestnet: walletState.isTestnet,
  };
}
