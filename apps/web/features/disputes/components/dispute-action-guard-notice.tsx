"use client";

import { RouteCallout } from "@/features/common";

export function DisputeActionGuardNotice() {
  return (
    <RouteCallout tone="warning">
      This escrow is currently disputed. Release and cancellation actions are paused during review.
    </RouteCallout>
  );
}
