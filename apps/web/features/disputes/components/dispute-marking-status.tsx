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
      message: "Stellar confirmed the payment hold is marked as disputed.",
      transactionHash: transactionHash ?? localOutcome?.transactionHash,
      canRetry: false,
      tone: "success" as const,
    };
  }
  if (localOutcome?.kind === "confirmed_sync_pending") {
    return {
      message:
        "Stellar confirmed this. Highrable is still saving the result. Don't send another transaction.",
      transactionHash: localOutcome.transactionHash,
      canRetry: false,
      tone: "pending" as const,
    };
  }
  if (localOutcome?.kind === "pending") {
    return {
      message:
        "The result isn't known yet. Check View on Stellar, or wait for Highrable to check it, before you try again.",
      transactionHash: localOutcome.transactionHash ?? transactionHash,
      canRetry: false,
      tone: "pending" as const,
    };
  }
  if (status === "marking") {
    return {
      message:
        "Marking the payment hold as disputed is still in progress. Don't start another one until it finishes.",
      transactionHash,
      canRetry: false,
      tone: "pending" as const,
    };
  }
  if (transactionHash) {
    return {
      message:
        "Highrable already has a transaction for this attempt. Wait for its result before you try again.",
      transactionHash,
      canRetry: false,
      tone: "warning" as const,
    };
  }
  return {
    message:
      status === "mark_failed"
        ? terminal
          ? "Marking on Stellar failed before anything was sent. This dispute is closed."
          : "Marking on Stellar failed before anything was sent. You can try again."
        : terminal
          ? "The dispute is closed. The payment hold was never marked on Stellar."
          : "The dispute is saved, but the payment hold isn't marked on Stellar yet. You can start it now.",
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
        <p className="m-0">Highrable is still saving the result. Don't send another transaction.</p>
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
            View on Stellar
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
          {retryPhase ? "Marking on Stellar…" : "Retry Marking on Stellar"}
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
          {retryPhase ? "Saving…" : "Retry Saving Result"}
        </Button>
      ) : null}
    </section>
  );
}
