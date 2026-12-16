"use client";

import { Notice } from "@repo/ui/components/highrable/core/notice";
import React from "react";

export function DisputeActionGuardNotice() {
  return (
    <Notice tone="warning" title="This Payment Is in a Dispute">
      Releasing and cancelling the payment are paused while a Highrable reviewer looks at the case.
    </Notice>
  );
}
