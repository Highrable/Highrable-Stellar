"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { api } from "@repo/convex-client";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { useQuery } from "convex/react";
import { Scale, Wallet } from "lucide-react";
import Link from "next/link";
import React from "react";

import { formatDisputeDate, getDisputeReasonLabel } from "../lib";
import { DisputeOnChainStatusBadge, DisputeStatusBadge } from "./dispute-status-badge";

export function DisputeList() {
  const walletIdentity = useHighrableWalletIdentity();
  const disputes = useQuery(
    api.disputes.getDisputesForWallet,
    walletIdentity.walletAddress ? { walletAddress: walletIdentity.walletAddress } : "skip",
  );
  const visibleDisputes = disputes?.filter(
    (dispute) =>
      dispute.clientWallet.toUpperCase() === walletIdentity.walletAddress?.toUpperCase() ||
      dispute.freelancerWallet.toUpperCase() === walletIdentity.walletAddress?.toUpperCase(),
  );

  if (!walletIdentity.walletAddress) {
    return (
      <EmptyState
        icon={Wallet}
        title="Connect Your Wallet"
        description="Connect your wallet to view disputes."
      />
    );
  }

  if (visibleDisputes === undefined) {
    return (
      <SkeletonGroup label="Loading disputes" className="grid gap-3">
        {[0, 1].map((row) => (
          <div key={row} className="grid gap-2 rounded-hr-lg border border-line bg-surface p-4">
            <Skeleton variant="title" width="45%" />
            <Skeleton width="70%" />
          </div>
        ))}
      </SkeletonGroup>
    );
  }

  if (visibleDisputes.length === 0) {
    return (
      <EmptyState
        icon={Scale}
        title="No Disputes"
        description="No disputes found for this wallet."
      />
    );
  }

  return (
    <ul className="m-0 grid gap-3 p-0">
      {visibleDisputes.map((dispute) => {
        const isClient =
          dispute.clientWallet.toUpperCase() === walletIdentity.walletAddress?.toUpperCase();

        return (
          <li
            key={dispute._id}
            className="relative grid list-none gap-3 rounded-hr-lg border border-line bg-surface p-4 transition-colors hover:border-line-strong md:grid-cols-[minmax(0,1fr)_auto] md:items-center"
          >
            <div className="grid min-w-0 gap-1">
              <span className="font-mono text-caption text-ink-3">{dispute.disputeNumber}</span>
              <Link
                href={`/disputes/${dispute._id}`}
                className="text-card-title text-ink after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                {dispute.title}
              </Link>
              <p className="m-0 flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-2">
                <span>{getDisputeReasonLabel(dispute.reasonCategory)}</span>
                <span>Opened {formatDisputeDate(dispute.openedAt)}</span>
                <span>{`Your role: ${isClient ? "Client" : "Freelancer"}`}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              <DisputeStatusBadge status={dispute.status} />
              <DisputeOnChainStatusBadge
                status={dispute.onChainStatus}
                transactionHash={dispute.transactionHash}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
