import type { TClientTrustStats } from "@/features/client-profile/types";

export type TClientTrustTone = "positive" | "neutral" | "warning" | "danger";

export type TClientTrustIndicator = {
  readonly label: string;
  readonly description: string;
  readonly tone: TClientTrustTone;
};

export function getClientTrustIndicator(stats: TClientTrustStats): TClientTrustIndicator {
  if (stats.disputedEscrows > 0) {
    return {
      label: "Dispute Activity Detected",
      description: "Some of this client's payment holds went to a dispute.",
      tone: "danger",
    };
  }

  if (
    stats.cancellationRate !== null &&
    stats.cancelledEscrows >= 3 &&
    stats.cancellationRate >= 0.5
  ) {
    return {
      label: "High Cancellation Activity",
      description: "This client cancelled many of their payment holds.",
      tone: "warning",
    };
  }

  if (
    stats.completedEscrows >= 3 &&
    (stats.disputeRate === null || stats.disputeRate <= 0.1) &&
    (stats.cancellationRate === null || stats.cancellationRate < 0.5)
  ) {
    return {
      label: "Consistent Payment History",
      description: "This client has funded and paid out several payment holds.",
      tone: "positive",
    };
  }

  if (stats.fundedEscrows > 0) {
    return {
      label: "Has Funded a Payment Hold",
      description: "This client has funded at least one Highrable payment hold.",
      tone: "positive",
    };
  }

  if (stats.jobsPosted > 0) {
    return {
      label: "No Funded History Yet",
      description: "This client has posted work, but hasn't funded a payment hold yet.",
      tone: "warning",
    };
  }

  return {
    label: "No Payment History Yet",
    description: "This client hasn't posted or funded any jobs yet.",
    tone: "neutral",
  };
}
