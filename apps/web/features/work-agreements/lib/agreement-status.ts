import type { TStatusTone } from "@repo/ui/components/highrable/core/status-badge";

export type TAgreementStatus =
  | "draft"
  | "pending_preview"
  | "ready_to_send"
  | "pending_acceptance"
  | "accepted"
  | "locked"
  | "superseded"
  | "rejected"
  | "cancelled";

export type TAgreementViewerRole = "client" | "freelancer";

/** Plain name and badge tone for each agreement status. */
export const AGREEMENT_STATUS: Record<TAgreementStatus, { label: string; tone: TStatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  pending_preview: { label: "Draft", tone: "neutral" },
  ready_to_send: { label: "Ready to Send", tone: "neutral" },
  pending_acceptance: { label: "Waiting for Freelancer", tone: "info" },
  accepted: { label: "Accepted", tone: "success" },
  locked: { label: "Locked", tone: "success" },
  superseded: { label: "Replaced", tone: "neutral" },
  rejected: { label: "Declined", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export function getAgreementStatus(status?: TAgreementStatus) {
  return status
    ? AGREEMENT_STATUS[status]
    : { label: "No Agreement Yet", tone: "neutral" as const };
}

export const AGREEMENT_STEPS = [
  { id: "write", title: "Write the Terms" },
  { id: "review", title: "Freelancer Reviews" },
  { id: "agreed", title: "Both Agree" },
] as const;

/** The step to highlight, or null when the agreement has ended (cancelled, replaced). */
export function getAgreementStep(status: TAgreementStatus): string | null {
  switch (status) {
    case "draft":
    case "pending_preview":
    case "ready_to_send":
      return "write";
    case "pending_acceptance":
    case "rejected":
      return "review";
    case "accepted":
    case "locked":
      return "agreed";
    default:
      return null;
  }
}

/** One plain sentence about where the agreement stands, for the job page card. */
export function getAgreementSummary(status: TAgreementStatus, role: TAgreementViewerRole): string {
  const isClient = role === "client";
  switch (status) {
    case "draft":
    case "pending_preview":
    case "ready_to_send":
      return isClient
        ? "Check the terms, then send them to the freelancer."
        : "The client is still writing the terms.";
    case "pending_acceptance":
      return isClient
        ? "Sent. Waiting for the freelancer to accept."
        : "The client sent the terms. Read them and accept or decline.";
    case "accepted":
      return isClient ? "The freelancer accepted these terms." : "You accepted these terms.";
    case "locked":
      return "These terms are locked and can't change.";
    case "rejected":
      return isClient
        ? "The freelancer declined. Revise the terms or choose another freelancer."
        : "You declined these terms. The client can send a revised version.";
    case "superseded":
      return "A newer version replaced this one.";
    case "cancelled":
      return "This agreement was cancelled.";
  }
}

/** True when the viewer is the one who has to act next. */
export function agreementNeedsAction(status: TAgreementStatus, role: TAgreementViewerRole) {
  if (role === "freelancer") return status === "pending_acceptance";
  return (
    status === "draft" ||
    status === "pending_preview" ||
    status === "ready_to_send" ||
    status === "rejected"
  );
}

export function getAgreementButtonLabel(status: TAgreementStatus, role: TAgreementViewerRole) {
  if (role === "freelancer" && status === "pending_acceptance") return "Review and Accept";
  if (role === "client") {
    if (status === "draft" || status === "pending_preview" || status === "ready_to_send") {
      return "Review and Send";
    }
    if (status === "rejected") return "See Response";
  }
  return "Open Agreement";
}

/** Revision terms in plain words, e.g. "Up to 2 rounds of changes". */
export function describeRevisions(policy?: string | null, limit?: number | null): string {
  if (policy === "unlimited") return "Unlimited rounds of changes";
  if (policy === "none") return "No rounds of changes included";
  if (policy === "fixed" && typeof limit === "number") {
    return limit === 1 ? "Up to 1 round of changes" : `Up to ${limit} rounds of changes`;
  }
  if (policy) return typeof limit === "number" ? `${policy} (limit ${limit})` : policy;
  return "Not set";
}
