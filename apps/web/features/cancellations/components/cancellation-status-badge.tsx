"use client";

import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import React from "react";

import type { TConvexDoc } from "@repo/convex-client";
import type { TStatusTone } from "@repo/ui/components/highrable/core/status-badge";

type TCancellationStatus = TConvexDoc<"cancellationRequests">["status"];

interface ICancellationStatusBadgeProps {
  readonly status: TCancellationStatus;
}

/** Plain name and badge tone for each cancellation request status. */
export const CANCELLATION_STATUS: Record<
  TCancellationStatus,
  { label: string; tone: TStatusTone }
> = {
  draft: { label: "Draft", tone: "neutral" },
  pending_freelancer_response: { label: "Waiting for Freelancer", tone: "info" },
  approved_for_cancel: { label: "Approved", tone: "warning" },
  rejected_by_freelancer: { label: "Declined by Freelancer", tone: "danger" },
  cancel_pending_on_chain: { label: "Cancelling on Stellar", tone: "info" },
  cancelled_on_chain: { label: "Cancelled", tone: "success" },
  cancel_failed: { label: "Didn't Finish", tone: "danger" },
  blocked: { label: "Blocked", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
  withdrawn: { label: "Withdrawn", tone: "neutral" },
};

export function CancellationStatusBadge({ status }: ICancellationStatusBadgeProps) {
  const { label, tone } = CANCELLATION_STATUS[status];
  return <StatusBadge tone={tone}>{label}</StatusBadge>;
}
