"use client";

import { formatAssetLabel } from "@/core/stellar/assets";
import { formatAmount } from "@/features/dashboard/lib/format";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { useQuery } from "convex/react";
import Link from "next/link";
import React from "react";

interface IClientTrustCardProps {
  readonly clientWallet: string;
  readonly compact?: boolean;
}

export function ClientTrustCard({ clientWallet, compact = false }: IClientTrustCardProps) {
  const trustStats = useQuery(
    api.escrows.getClientTrustStats,
    clientWallet.trim().length > 0 ? { clientWallet } : "skip",
  );

  if (trustStats === undefined) {
    return <p className="text-sm text-ink-2">Loading client history…</p>;
  }

  const fundedAssets =
    trustStats.totalEscrowFundedByAsset.length > 0
      ? trustStats.totalEscrowFundedByAsset
          .map((row) => `${formatAmount(row.amount)} ${formatAssetLabel(row.asset)}`)
          .join(", ")
      : "None yet";

  const rows: readonly (readonly [string, string | number])[] = [
    ["Jobs Posted", trustStats.jobsPosted],
    ["Jobs Funded", trustStats.fundedJobs],
    ["Jobs Completed", trustStats.completedJobs],
    ["Jobs Disputed", trustStats.disputedJobs],
    ["Total Put on Hold", fundedAssets],
  ];

  return (
    <div className="space-y-3">
      <dl
        className={
          compact
            ? "space-y-1.5 text-sm"
            : "grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3"
        }
      >
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-ink-2">{label}</dt>
            <dd className="text-right font-medium text-ink tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Link
        href={`/clients/${encodeURIComponent(clientWallet)}`}
        className="inline-flex text-sm font-medium text-accent-text hover:underline"
      >
        View {shortenWalletAddress(clientWallet)}'s profile
      </Link>
    </div>
  );
}
