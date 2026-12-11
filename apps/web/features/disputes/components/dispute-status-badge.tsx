"use client";

import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import React from "react";

import type { TDisputeOnChainStatus, TDisputeStatus } from "../types";

import {
  getDisputeOnChainStatusLabel,
  getDisputeStatusLabel,
  isTerminalDisputeStatus,
} from "../lib";

export function DisputeStatusBadge({ status }: { readonly status: TDisputeStatus }) {
  const tone =
    status === "cancelled" ? "neutral" : isTerminalDisputeStatus(status) ? "success" : "warning";

  return <StatusBadge tone={tone}>{getDisputeStatusLabel(status)}</StatusBadge>;
}

export function DisputeOnChainStatusBadge({
  status,
  transactionHash,
  localOutcome,
}: {
  readonly status: TDisputeOnChainStatus;
  readonly transactionHash?: string;
  readonly localOutcome?: "pending" | "confirmed_sync_pending";
}) {
  const effectiveOutcome =
    status === "marked" && localOutcome === "pending" ? undefined : localOutcome;
  const tone =
    status === "marked" && !effectiveOutcome
      ? "success"
      : status === "mark_failed" && !effectiveOutcome
        ? "danger"
        : "neutral";

  return (
    <StatusBadge tone={tone}>
      Stellar:{" "}
      {effectiveOutcome === "pending"
        ? "Result Pending"
        : effectiveOutcome === "confirmed_sync_pending"
          ? "Saving Result"
          : (status === "mark_failed" || status === "not_marked") && transactionHash
            ? "Waiting for Stellar Result"
            : getDisputeOnChainStatusLabel(status)}
    </StatusBadge>
  );
}
