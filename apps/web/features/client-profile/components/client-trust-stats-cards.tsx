import {
  formatAssetAmountList,
  formatPercent,
} from "@/features/client-profile/lib/client-profile-format";
import { StatGrid } from "@/features/common";
import React from "react";

import type { TClientTrustStats } from "@/features/client-profile/types";

type TStatItem = {
  readonly label: string;
  readonly value: string;
  readonly helper: string;
};

export function ClientTrustStatsCards({ stats }: { readonly stats: TClientTrustStats }) {
  const totalFunded = formatAssetAmountList(
    stats.totalEscrowFundedByAsset,
    "No funded payment hold history yet.",
  );
  const totalPaid = formatAssetAmountList(stats.totalPaidByAsset, "No completed payments yet.");
  const statItems: readonly TStatItem[] = [
    {
      label: "Jobs Posted",
      value: stats.jobsPosted.toString(),
      helper: "Jobs created by this wallet",
    },
    {
      label: "Payment Holds Funded",
      value: stats.fundedEscrows.toString(),
      helper: `${stats.escrowsCreated} payment hold${stats.escrowsCreated === 1 ? "" : "s"} created`,
    },
    {
      label: "Completed Payments",
      value: stats.completedEscrows.toString(),
      helper: "Payments that were paid out",
    },
    {
      label: "Total Put on Hold",
      value: totalFunded,
      helper: "Funded, submitted and released",
    },
    {
      label: "Total Paid",
      value: totalPaid,
      helper: "Released to freelancers",
    },
    {
      label: "Funding Reliability",
      value: formatPercent(stats.fundingReliabilityRate),
      helper: "Funded out of created",
    },
    {
      label: "Disputed",
      value: stats.disputedEscrows.toString(),
      helper: `${formatPercent(stats.disputeRate)} dispute rate`,
    },
    {
      label: "Cancelled",
      value: stats.cancelledEscrows.toString(),
      helper: `${formatPercent(stats.cancellationRate)} cancellation rate`,
    },
  ];

  return (
    <StatGrid
      items={statItems.map((item) => ({ label: item.label, value: item.value, note: item.helper }))}
    />
  );
}
