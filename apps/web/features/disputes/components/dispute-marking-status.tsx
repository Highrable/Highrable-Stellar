"use client";

import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { Button } from "@repo/ui/components/ui/button";
import React from "react";

import type { TDisputeOnChainStatus } from "../types";
import type { TParticipantMarkRecordingContext } from "./participant-marking";

export type TLocalMarkOutcome =
  | {
      kind: "pending";
      disputeId: string;
      transactionHash?: string;
      recordingContext?: TParticipantMarkRecordingContext;
    }
  | {
      kind: "confirmed_sync_pending";
      disputeId: string;
      transactionHash: string;
      recordingContext: TParticipantMarkRecordingContext;
      recordingFailed?: boolean;
    };

export function getDisputeMarkingPresentation(
  status: TDisputeOnChainStatus,
  transactionHash?: string,
  localOutcome?: TLocalMarkOutcome | null,
  terminal = false,
) {
  if (status === "marked") {
    return {
      message: "Escrow dispute marking is confirmed on Stellar.",
      transactionHash: transactionHash ?? localOutcome?.transactionHash,
      canRetry: false,
      tone: "success" as const,
    };
  }
  if (localOutcome?.kind === "confirmed_sync_pending") {
    return {
      message:
        "Stellar confirmed this transaction. Highrable is still recording the result. Do not submit another transaction.",
      transactionHash: localOutcome.transactionHash,
      canRetry: false,
      tone: "pending" as const,
    };
  }
  if (localOutcome?.kind === "pending") {
    return {
      message:
        "The transaction outcome is uncertain. Check Stellar Expert or wait for reconciliation before trying again.",
      transactionHash: localOutcome.transactionHash ?? transactionHash,
      canRetry: false,
      tone: "pending" as const,
    };
  }
  if (status === "marking") {
    return {
      message:
        "Escrow dispute marking is pending. Do not start another transaction until its outcome is known.",
      transactionHash,
      canRetry: false,
      tone: "pending" as const,
    };
  }
  if (transactionHash) {
    return {
      message:
        "The marking attempt has a recorded transaction hash. Reconcile its outcome before retrying.",
      transactionHash,
      canRetry: false,
      tone: "warning" as const,
    };
  }
  return {
    message:
      status === "mark_failed"
        ? terminal
          ? "Escrow dispute marking failed before a transaction hash was recorded. This dispute is closed."
          : "Escrow dispute marking failed before a transaction hash was recorded. You can retry."
        : terminal
          ? "The dispute is closed without a recorded escrow marking transaction."
          : "The dispute is saved, but escrow marking has not started. You can start it now.",
    transactionHash: undefined,
    canRetry: !terminal,
    tone: status === "mark_failed" ? ("warning" as const) : ("pending" as const),
  };
}

export function DisputeMarkingStatus({
  status,
  transactionHash,
  localOutcome,
  retryPhase,
  retryError,
  onRetry,
  onRetryRecording,
  terminal = false,
}: {
  readonly status: TDisputeOnChainStatus;
  readonly transactionHash?: string;
  readonly localOutcome?: TLocalMarkOutcome | null;
  readonly retryPhase: string | null;
  readonly retryError: string | null;
  readonly onRetry: () => void;
  readonly onRetryRecording?: () => void;
  readonly terminal?: boolean;
}) {
  const presentation = getDisputeMarkingPresentation(
    status,
    transactionHash,
    localOutcome,
    terminal,
  );
  const toneClass =
    presentation.tone === "success"
      ? "border-success-line bg-success-soft text-success-text"
      : presentation.tone === "warning"
        ? "border-warning-line bg-warning-soft text-warning-text"
        : "border-line bg-surface-sunken text-ink-2";
  const hash = presentation.transactionHash?.trim();
  const pendingOutcomeReconciled = status === "marked" && localOutcome?.kind === "pending";

  return (
    <section
      aria-label="Stellar status"
      className={`grid gap-2 rounded-hr-md border px-4 py-3 text-body-sm ${toneClass}`}
    >
      <p className="m-0">{presentation.message}</p>
      {status === "marked" && localOutcome?.kind === "confirmed_sync_pending" ? (
        <p className="m-0">
          Highrable is still recording the result. Do not submit another transaction.
        </p>
      ) : null}
      {retryPhase ? (
        <p role="status" className="m-0">
          {retryPhase}
        </p>
      ) : null}
      {retryError && !pendingOutcomeReconciled ? (
        <p role="alert" className="m-0 font-medium text-danger-text">
          {retryError}
        </p>
      ) : null}
      {hash ? (
        <Button asChild variant="outline" size="sm" className="w-fit">
          <a href={getTxExplorerUrl(hash)} target="_blank" rel="noopener noreferrer">
            View transaction on Stellar Expert
          </a>
        </Button>
      ) : null}
      {presentation.canRetry ? (
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="w-fit"
          disabled={Boolean(retryPhase)}
          onClick={onRetry}
        >
          {retryPhase ? "Marking escrow..." : "Retry escrow marking"}
        </Button>
      ) : null}
      {localOutcome?.kind === "confirmed_sync_pending" &&
      localOutcome.recordingFailed &&
      onRetryRecording ? (
        <Button
          type="button"
          variant="primary"
          size="sm"
          className="w-fit"
          disabled={Boolean(retryPhase)}
          onClick={onRetryRecording}
        >
          {retryPhase ? "Recording..." : "Retry recording confirmation"}
        </Button>
      ) : null}
    </section>
  );
}
