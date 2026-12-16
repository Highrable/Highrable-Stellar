import type { TProofEscrow, TProofStatus, TProofType } from "../types";

export function getPaymentStatusLabel(status: TProofEscrow["status"]): string {
  const labels: Record<TProofEscrow["status"], string> = {
    created: "Started",
    funded: "Payment secured",
    submitted: "Work in review",
    released: "Paid",
    cancelled: "Cancelled",
    disputed: "Under review",
  };

  return labels[status];
}

export const PROOF_STATUS_LABELS: Record<TProofStatus, string> = {
  escrow_created: "Payment Hold Created",
  verified_funded: "Payment Secured",
  work_submitted: "Work Submitted",
  paid: "Paid",
  cancelled: "Cancelled",
  disputed: "Disputed",
};

export const PROOF_TYPE_LABELS: Record<TProofType, string> = {
  micro_gig: "Quick Job",
  milestone: "Milestone",
};

export function getProofSummary(status: TProofStatus, proofType: TProofType): string {
  if (status === "paid") {
    return proofType === "milestone"
      ? "This milestone was approved and paid through Highrable."
      : "This quick job was approved and paid through Highrable.";
  }

  if (status === "verified_funded") {
    return "The money is in the payment hold, but it hasn't been released yet.";
  }

  if (status === "work_submitted") {
    return "Work was sent for review. Payment waits for client approval.";
  }

  if (status === "escrow_created") {
    return "The payment hold is set up, but the money isn't in it yet.";
  }

  if (status === "cancelled") {
    return "This payment was cancelled. It does not prove completed paid work.";
  }

  return "This payment is under review.";
}

export function getPaymentProofCopy(status: TProofStatus): string {
  switch (status) {
    case "escrow_created":
      return "The payment hold is set up, but the money isn't in it yet.";
    case "verified_funded":
      return "The money for this work is in the payment hold.";
    case "work_submitted":
      return "Work was sent for review. Payment waits for client approval.";
    case "paid":
      return "Payment was released to the freelancer.";
    case "cancelled":
      return "This payment was cancelled.";
    case "disputed":
      return "This payment is under review.";
  }
}

export function getTimelineEventState(
  eventType: "created" | "funded" | "submitted" | "released" | "reputation",
  escrow: TProofEscrow,
  hasReputationRecord: boolean,
): "complete" | "current" | "pending" {
  if (eventType === "created") {
    return "complete";
  }

  if (eventType === "funded") {
    return ["funded", "submitted", "released"].includes(escrow.status) ? "complete" : "pending";
  }

  if (eventType === "submitted") {
    return ["submitted", "released"].includes(escrow.status) ? "complete" : "pending";
  }

  if (eventType === "released") {
    return escrow.status === "released" ? "complete" : "pending";
  }

  return hasReputationRecord ? "complete" : escrow.status === "released" ? "current" : "pending";
}
