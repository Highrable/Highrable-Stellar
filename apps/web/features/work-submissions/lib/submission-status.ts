/**
 * Plain words for where a piece of work stands, and the steps it goes
 * through. One table, so the job page, the work window and the history all
 * say the same thing.
 */

import type { TStatusTone } from "@repo/ui/components/highrable/core/status-badge";

type TSubmissionStatus =
  | "draft"
  | "submitted_for_review"
  | "revision_requested"
  | "revision_submitted"
  | "accepted_for_final"
  | "submitted"
  | "anchoring"
  | "anchored"
  | "anchor_failed"
  | "cancelled";

export const SUBMISSION_STATUS: Record<TSubmissionStatus, { label: string; tone: TStatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  submitted_for_review: { label: "Waiting for Client Review", tone: "warning" },
  revision_requested: { label: "Changes Requested", tone: "warning" },
  revision_submitted: { label: "Revised Version Sent", tone: "warning" },
  accepted_for_final: { label: "Accepted, Ready to Record", tone: "info" },
  submitted: { label: "Sent", tone: "info" },
  anchoring: { label: "Recording on Stellar", tone: "info" },
  anchored: { label: "Delivered", tone: "success" },
  anchor_failed: { label: "Recording Didn't Finish", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export function getSubmissionStatus(status: string): { label: string; tone: TStatusTone } {
  return (
    SUBMISSION_STATUS[status as TSubmissionStatus] ?? {
      label: status.replace(/_/g, " "),
      tone: "neutral",
    }
  );
}

export const PREVIEW_STEPS = [
  { id: "send", title: "Send a Preview" },
  { id: "review", title: "Client Reviews" },
  { id: "record", title: "Record Final Work" },
  { id: "paid", title: "Get Paid" },
] as const;

export const DIRECT_STEPS = [
  { id: "send", title: "Send Final Work" },
  { id: "paid", title: "Get Paid" },
] as const;

/**
 * Which step the work is on. With previews (revisions allowed) the client
 * reviews a preview, then the freelancer records the accepted version on
 * Stellar. Without previews, sending records it right away.
 */
export function getCurrentWorkStep(input: {
  readonly previewEnabled: boolean;
  readonly latestStatus: string | null;
  readonly escrowStatus?: string;
}): "send" | "review" | "record" | "paid" {
  const { previewEnabled, latestStatus, escrowStatus } = input;
  if (escrowStatus === "submitted" || escrowStatus === "released" || latestStatus === "anchored") {
    return "paid";
  }
  if (!previewEnabled || latestStatus === null || latestStatus === "draft") return "send";
  if (
    latestStatus === "accepted_for_final" ||
    latestStatus === "anchoring" ||
    latestStatus === "anchor_failed"
  ) {
    return "record";
  }
  if (latestStatus === "revision_requested") return "send";
  return "review";
}
