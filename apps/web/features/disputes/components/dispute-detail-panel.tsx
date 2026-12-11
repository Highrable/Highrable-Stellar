"use client";

import { getRequiredEscrowActionConfig } from "@/core/config/stellar-contracts";
import { markDisputedOnChain } from "@/core/stellar/escrow-contract";
import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { getPasskeyEscrowExecutionReadiness } from "@/core/stellar/passkeySmartAccountExecutor";
import { normalizeStellarError } from "@/core/stellar/transaction";
import { getWalletNetworkMismatchMessage, isWalletOnConfiguredNetwork } from "@/core/wallet/config";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { AttachmentList } from "@/features/attachments/components";
import { showWarningToast, WalletAddressTile } from "@/features/common";
import { AgreementReferenceCard } from "@/features/work-agreements/components";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import React, { useEffect, useRef, useState } from "react";

import type { TDisputeReasonCategory } from "../types";
import type { TLocalMarkOutcome } from "./dispute-marking-status";
import type { TParticipantMarkRecordingContext } from "./participant-marking";
import type { TConvexId } from "@repo/convex-client";

import { formatDisputeDate, getDisputeReasonLabel, isTerminalDisputeStatus } from "../lib";
import { DisputeMarkingStatus, getDisputeMarkingPresentation } from "./dispute-marking-status";
import { DisputeParticipantActions } from "./dispute-participant-actions";
import { DisputeOnChainStatusBadge, DisputeStatusBadge } from "./dispute-status-badge";
import { ParticipantDisputeTimeline } from "./dispute-timeline";
import {
  createParticipantMarkingScopeKey,
  getParticipantTransactionHash,
  isParticipantOutcomeUncertain,
} from "./participant-marking";

function createClientRequestId(escrowId: string): string {
  const uniqueId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `mark_disputed:retry:${escrowId}:${uniqueId}`;
}

export function DisputeDetailPanel({ disputeId }: { readonly disputeId: string }) {
  const { address, walletState, signTransaction } = useWallet();
  const walletIdentity = useHighrableWalletIdentity();
  const markStarted = useMutation(api.disputes.markDisputeOnChainStarted);
  const markSucceeded = useMutation(api.disputes.markDisputeOnChainSucceeded);
  const markFailed = useMutation(api.disputes.markDisputeOnChainFailed);
  const updateEscrowStatus = useMutation(api.escrows.updateEscrowStatus);
  const updateMilestoneEscrowStatus = useMutation(api.milestones.updateMilestoneEscrowStatus);
  const createTransaction = useMutation(api.transactions.createTransaction);
  const updateTransactionStatus = useMutation(api.transactions.updateTransactionStatus);
  const permission = useQuery(
    api.disputes.canViewDispute,
    walletIdentity.walletAddress
      ? {
          disputeId: disputeId as TConvexId<"disputes">,
          viewerWallet: walletIdentity.walletAddress,
        }
      : "skip",
  );
  const dispute = useQuery(
    api.disputes.getDispute,
    walletIdentity.walletAddress && permission?.allowed
      ? {
          disputeId: disputeId as TConvexId<"disputes">,
          viewerWallet: walletIdentity.walletAddress,
        }
      : "skip",
  );
  const agreementContext = useQuery(
    api.work_agreements.getAgreementContextForDispute,
    walletIdentity.walletAddress && permission?.allowed
      ? {
          disputeId: disputeId as TConvexId<"disputes">,
          viewerWallet: walletIdentity.walletAddress,
        }
      : "skip",
  );
  const executionContextKey = createParticipantMarkingScopeKey({
    caseId: disputeId,
    parentId: disputeId,
    escrowId: dispute?.onChainEscrowId ?? "",
    walletAddress: walletIdentity.walletAddress,
    walletType: walletIdentity.walletType,
    connectedWalletAddress: address,
    isConnected: walletIdentity.isConnected && walletState.isConnected,
    network: walletState.network,
    isTestnet: walletState.isTestnet,
    canWriteContracts: walletState.canWriteContracts,
    hasSigner: Boolean(signTransaction),
    permission: permission?.allowed,
  });
  type TExecutionToken = { readonly generation: number; readonly operationId: string };
  type TScopedLocalMarkOutcome = TLocalMarkOutcome & { readonly scopeKey: string };
  const contextKeyRef = useRef(executionContextKey);
  const generationRef = useRef(0);
  const mountedRef = useRef(true);
  const executionRef = useRef<TExecutionToken | null>(null);
  const retryInFlight = useRef(false);
  const [retryPhase, setRetryPhase] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [localOutcome, setLocalOutcome] = useState<TScopedLocalMarkOutcome | null>(null);

  if (contextKeyRef.current !== executionContextKey) {
    contextKeyRef.current = executionContextKey;
    generationRef.current += 1;
    executionRef.current = null;
    retryInFlight.current = false;
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      generationRef.current += 1;
      executionRef.current = null;
      retryInFlight.current = false;
    };
  }, []);

  useEffect(() => {
    setRetryPhase(null);
    setRetryError(null);
    setLocalOutcome(null);
  }, [executionContextKey]);

  const isCurrent = (): boolean =>
    mountedRef.current && contextKeyRef.current === executionContextKey;
  const isExecutionCurrent = (token: TExecutionToken): boolean =>
    isCurrent() && generationRef.current === token.generation && executionRef.current === token;
  const assertExecutionCurrent = (token: TExecutionToken): void => {
    if (!isExecutionCurrent(token)) {
      throw new Error("Dispute marking context changed; stopping the obsolete attempt.");
    }
  };
  const visibleLocalOutcome =
    localOutcome?.scopeKey === executionContextKey && localOutcome.disputeId === dispute?._id
      ? localOutcome
      : null;

  const recordConfirmedMark = async (
    recordingContext: TParticipantMarkRecordingContext,
    token: TExecutionToken,
  ): Promise<boolean> => {
    if (!isExecutionCurrent(token)) return false;
    setRetryPhase("Recording confirmed transaction...");
    try {
      assertExecutionCurrent(token);
      await markSucceeded({
        disputeId: recordingContext.disputeId as TConvexId<"disputes">,
        actorWallet: recordingContext.actorWallet,
        actorWalletType: recordingContext.actorWalletType,
        transactionHash: recordingContext.transactionHash,
        stellarExpertUrl: getTxExplorerUrl(recordingContext.transactionHash),
      });
      assertExecutionCurrent(token);
      await updateTransactionStatus({
        clientRequestId: recordingContext.clientRequestId,
        txHash: recordingContext.transactionHash,
        status: "success",
      });
      assertExecutionCurrent(token);
      if (recordingContext.milestoneId) {
        await updateMilestoneEscrowStatus({
          milestoneId: recordingContext.milestoneId as TConvexId<"milestones">,
          escrowId: recordingContext.onChainEscrowId,
          status: "disputed",
          txHash: recordingContext.transactionHash,
          txType: "mark_disputed",
        });
      } else {
        await updateEscrowStatus({
          escrowId: recordingContext.onChainEscrowId,
          status: "disputed",
          txHash: recordingContext.transactionHash,
          txType: "mark_disputed",
        });
      }
      assertExecutionCurrent(token);
      setLocalOutcome(null);
      setRetryError(null);
      return true;
    } catch (error) {
      if (!isExecutionCurrent(token)) return false;
      setLocalOutcome({
        kind: "confirmed_sync_pending",
        disputeId: recordingContext.disputeId,
        transactionHash: recordingContext.transactionHash,
        recordingContext,
        recordingFailed: true,
        scopeKey: executionContextKey,
      });
      setRetryError(
        `Stellar confirmed the transaction, but Highrable could not finish recording it: ${normalizeStellarError(error)}`,
      );
      return false;
    }
  };

  const handleRetryRecording = async () => {
    if (
      executionRef.current ||
      !isCurrent() ||
      !visibleLocalOutcome ||
      visibleLocalOutcome.kind !== "confirmed_sync_pending" ||
      !visibleLocalOutcome.recordingFailed
    ) {
      return;
    }
    const token: TExecutionToken = {
      generation: generationRef.current,
      operationId: visibleLocalOutcome.recordingContext.clientRequestId,
    };
    executionRef.current = token;
    retryInFlight.current = true;
    setRetryError(null);
    try {
      await recordConfirmedMark(visibleLocalOutcome.recordingContext, token);
    } finally {
      if (executionRef.current === token) {
        executionRef.current = null;
        retryInFlight.current = false;
        if (isCurrent()) setRetryPhase(null);
      }
    }
  };

  const handleRetryMarkDisputed = async () => {
    const setRetryWarning = (message: string) => {
      if (!isCurrent()) return;
      setRetryError(message);
      showWarningToast(message);
    };

    if (executionRef.current || retryInFlight.current || !isCurrent()) return;
    if (!dispute || !walletIdentity.walletAddress || !walletIdentity.walletType) {
      setRetryWarning("Connect your wallet to continue.");
      return;
    }

    if (
      !getDisputeMarkingPresentation(
        dispute.onChainStatus,
        dispute.transactionHash,
        visibleLocalOutcome,
        isTerminalDisputeStatus(dispute.status),
      ).canRetry
    ) {
      return;
    }

    if (!dispute.onChainEscrowId) {
      setRetryWarning("This dispute does not have an on-chain escrow id.");
      return;
    }

    let config: ReturnType<typeof getRequiredEscrowActionConfig>;
    try {
      config = getRequiredEscrowActionConfig();
    } catch (error) {
      setRetryWarning(normalizeStellarError(error));
      return;
    }

    const actorWallet = walletIdentity.walletAddress;
    const actorWalletType = walletIdentity.walletType;
    const clientRequestId = createClientRequestId(dispute.onChainEscrowId);
    const token: TExecutionToken = {
      generation: generationRef.current,
      operationId: clientRequestId,
    };
    executionRef.current = token;
    retryInFlight.current = true;
    setRetryPhase("Checking wallet readiness...");
    setRetryError(null);

    let knownHash: string | undefined;
    let mayHaveSubmitted = false;
    let transactionCreated = false;
    let markingStarted = false;
    try {
      assertExecutionCurrent(token);
      if (actorWalletType === "passkey_smart_account") {
        const readiness = await getPasskeyEscrowExecutionReadiness();
        assertExecutionCurrent(token);
        if (!readiness.canExecute) {
          throw new Error(
            readiness.reason ??
              "Network fees for passkey accounts aren't set up yet. Contact support.",
          );
        }
      } else {
        if (
          !address ||
          !walletState.isConnected ||
          address.toUpperCase() !== actorWallet.toUpperCase()
        ) {
          throw new Error("Connect the wallet for this dispute before retrying.");
        }
        if (!isWalletOnConfiguredNetwork(walletState)) {
          throw new Error(getWalletNetworkMismatchMessage("marking the escrow disputed"));
        }
        if (walletState.canWriteContracts === false) {
          throw new Error("This wallet can't approve payment hold actions right now.");
        }
      }
      assertExecutionCurrent(token);
      setRetryPhase("Preparing dispute marking...");
      await createTransaction({
        walletAddress: actorWallet,
        walletType: actorWalletType,
        type: "mark_disputed",
        clientRequestId,
        escrowId: dispute.onChainEscrowId,
        ...(dispute.jobId ? { jobId: dispute.jobId } : {}),
        ...(dispute.milestoneId ? { milestoneId: dispute.milestoneId } : {}),
        status: "pending",
      });
      assertExecutionCurrent(token);
      transactionCreated = true;
      await markStarted({
        disputeId: dispute._id,
        actorWallet,
        actorWalletType,
      });
      assertExecutionCurrent(token);
      markingStarted = true;

      const guardedSignTransaction = async (
        xdr: string,
        options?: { requiresServerSession?: boolean },
      ): Promise<string> => {
        void options;
        assertExecutionCurrent(token);
        const signedXdr = await signTransaction(xdr);
        assertExecutionCurrent(token);
        return signedXdr;
      };
      const result = await markDisputedOnChain({
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        escrowContractId: config.escrowContractId,
        sourceAddress: actorWallet,
        signTransaction: guardedSignTransaction,
        walletType: actorWalletType,
        operationId: clientRequestId,
        caller: actorWallet,
        escrowId: dispute.onChainEscrowId,
        onSigned: async ({ transactionHash }) => {
          assertExecutionCurrent(token);
          knownHash = transactionHash;
          await updateTransactionStatus({
            clientRequestId,
            txHash: transactionHash,
            status: "pending",
          });
          assertExecutionCurrent(token);
        },
        onPhase: (phase) => {
          if (!isExecutionCurrent(token)) return;
          setRetryPhase(
            {
              simulation: "Checking the transaction…",
              signing: "Waiting for wallet signature...",
              submission: "Submitting transaction...",
              confirmation: "Waiting for Stellar confirmation...",
            }[phase],
          );
          if (phase === "submission" || phase === "confirmation") mayHaveSubmitted = true;
        },
      });
      assertExecutionCurrent(token);
      const recordingContext: TParticipantMarkRecordingContext = {
        disputeId: dispute._id,
        actorWallet,
        actorWalletType,
        transactionHash: result.txHash,
        clientRequestId,
        onChainEscrowId: dispute.onChainEscrowId,
        ...(dispute.jobId ? { jobId: dispute.jobId } : {}),
        ...(dispute.milestoneId ? { milestoneId: dispute.milestoneId } : {}),
      };
      setLocalOutcome({
        kind: "confirmed_sync_pending",
        disputeId: dispute._id,
        transactionHash: result.txHash,
        recordingContext,
        scopeKey: executionContextKey,
      });
      await recordConfirmedMark(recordingContext, token);
    } catch (error) {
      if (!isExecutionCurrent(token)) return;
      const errorMessage = normalizeStellarError(error);
      const failedTxHash = knownHash ?? getParticipantTransactionHash(error);
      const uncertain = isParticipantOutcomeUncertain({
        error,
        mayHaveSubmitted,
        transactionHash: failedTxHash,
      });
      const outcomeUncertain = uncertain;
      if (transactionCreated) {
        try {
          assertExecutionCurrent(token);
          await updateTransactionStatus({
            clientRequestId,
            ...(failedTxHash ? { txHash: failedTxHash } : {}),
            status: outcomeUncertain ? "pending" : "failed",
            errorMessage,
          });
          assertExecutionCurrent(token);
        } catch {
          if (!isExecutionCurrent(token)) return;
        }
      }
      if (!outcomeUncertain && markingStarted) {
        try {
          assertExecutionCurrent(token);
          await markFailed({
            disputeId: dispute._id,
            actorWallet,
            actorWalletType,
            errorMessage,
          });
          assertExecutionCurrent(token);
        } catch {
          if (!isExecutionCurrent(token)) return;
        }
      }
      if (outcomeUncertain) {
        setLocalOutcome({
          kind: "pending",
          disputeId: dispute._id,
          ...(failedTxHash ? { transactionHash: failedTxHash } : {}),
          ...(failedTxHash
            ? {
                recordingContext: {
                  disputeId: dispute._id,
                  actorWallet,
                  actorWalletType,
                  transactionHash: failedTxHash,
                  clientRequestId,
                  onChainEscrowId: dispute.onChainEscrowId,
                  ...(dispute.jobId ? { jobId: dispute.jobId } : {}),
                  ...(dispute.milestoneId ? { milestoneId: dispute.milestoneId } : {}),
                },
              }
            : {}),
          scopeKey: executionContextKey,
        });
        setRetryError(`Transaction outcome is uncertain: ${errorMessage}`);
      } else {
        setRetryError(`Escrow marking failed before submission: ${errorMessage}`);
      }
    } finally {
      if (executionRef.current === token) {
        executionRef.current = null;
        retryInFlight.current = false;
        if (isCurrent()) setRetryPhase(null);
      }
    }
  };

  if (!walletIdentity.walletAddress) {
    return <p className="m-0 text-body-sm text-ink-2">Connect your wallet to view this dispute.</p>;
  }

  const loading = (
    <SkeletonGroup label="Loading dispute..." className="grid gap-4">
      <Skeleton variant="title" width="50%" />
      <Skeleton width="30%" />
      <Skeleton variant="media" height={200} />
    </SkeletonGroup>
  );
  const blocked = (message: string) => (
    <p
      className="m-0 rounded-hr-md border border-danger-line bg-danger-soft px-4 py-3 text-body-sm text-danger-text"
      role="alert"
    >
      {message}
    </p>
  );

  if (permission === undefined) return loading;
  if (!permission.allowed) {
    return blocked(
      permission.reason === "Dispute not found."
        ? "Dispute not found."
        : "You do not have access to this dispute.",
    );
  }
  if (dispute === undefined) return loading;
  if (dispute === null) return blocked("Dispute not found.");

  return (
    <div className="grid gap-6">
      <header className="grid gap-3 border-b border-line pb-5">
        <Link
          href="/disputes"
          className="inline-flex w-fit items-center gap-1 text-body-sm text-ink-2 hover:text-ink hover:underline"
        >
          <span aria-hidden="true">←</span> All Disputes
        </Link>
        <div className="grid gap-2">
          <p className="m-0 font-mono text-caption text-ink-3">{dispute.disputeNumber}</p>
          <h1 className="m-0 text-page-title text-ink">{dispute.title}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <DisputeStatusBadge status={dispute.status} />
            <DisputeOnChainStatusBadge
              status={dispute.onChainStatus}
              transactionHash={dispute.transactionHash}
              localOutcome={visibleLocalOutcome?.kind}
            />
          </div>
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 content-start gap-8">
          <section aria-labelledby="dispute-statement-title" className="grid gap-2">
            <h2 id="dispute-statement-title" className="m-0 text-section-title text-ink">
              What Happened
            </h2>
            <p className="m-0 max-w-3xl text-body whitespace-pre-wrap text-ink">
              {dispute.description}
            </p>
          </section>

          <DisputeMarkingStatus
            status={dispute.onChainStatus}
            transactionHash={dispute.transactionHash}
            localOutcome={visibleLocalOutcome}
            retryPhase={retryPhase}
            retryError={retryError}
            onRetry={() => void handleRetryMarkDisputed()}
            onRetryRecording={() => void handleRetryRecording()}
            terminal={isTerminalDisputeStatus(dispute.status)}
          />

          <DisputeParticipantActions
            disputeId={dispute._id}
            viewerWallet={walletIdentity.walletAddress}
          />

          <section aria-labelledby="dispute-evidence-title" className="grid gap-2">
            <h2 id="dispute-evidence-title" className="m-0 text-section-title text-ink">
              Evidence
            </h2>
            <AttachmentList attachments={dispute.attachments ?? []} readOnly />
          </section>

          <section aria-labelledby="dispute-timeline-title" className="grid gap-3">
            <h2 id="dispute-timeline-title" className="m-0 text-section-title text-ink">
              Timeline
            </h2>
            <ParticipantDisputeTimeline
              disputeId={dispute._id}
              viewerWallet={walletIdentity.walletAddress}
            />
          </section>
        </div>

        <aside className="order-first grid content-start gap-6 lg:order-none lg:border-l lg:border-line lg:pl-6">
          <section aria-labelledby="dispute-facts-title" className="grid gap-3">
            <h2 id="dispute-facts-title" className="m-0 text-card-title text-ink">
              Case Details
            </h2>
            <DetailList
              items={[
                {
                  label: "Reason",
                  value: getDisputeReasonLabel(dispute.reasonCategory as TDisputeReasonCategory),
                },
                { label: "Opened", value: formatDisputeDate(dispute.openedAt) },
              ]}
            />
            <WalletAddressTile address={dispute.clientWallet} label="Client" />
            <WalletAddressTile address={dispute.freelancerWallet} label="Freelancer" />
          </section>

          <section
            aria-labelledby="dispute-agreement-title"
            className="grid gap-3 border-t border-line pt-5"
          >
            <div>
              <h2 id="dispute-agreement-title" className="m-0 text-card-title text-ink">
                Agreement
              </h2>
              <p className="mt-0.5 mb-0 text-caption text-ink-2">
                The job terms both sides agreed to.
              </p>
            </div>
            <AgreementReferenceCard context={agreementContext} />
          </section>
        </aside>
      </div>
    </div>
  );
}
