"use client";

import { getRequiredEscrowActionConfig, STELLAR_NETWORK } from "@/core/config/stellar-contracts";
import {
  approveAndReleaseOnChain,
  cancelEscrowOnChain,
  createEscrowOnChain,
  EscrowIdRecoveryError,
  fundEscrowOnChain,
  getTokenBalanceOnChain,
  markDisputedOnChain,
  submitWorkOnChain,
} from "@/core/stellar/escrow-contract";
import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { bytesToHex, toBytesN32Hash } from "@/core/stellar/hashes";
import { getPasskeyEscrowExecutionReadiness } from "@/core/stellar/passkeySmartAccountExecutor";
import {
  parseEscrowAssetAmount,
  requireSupportedEscrowAsset,
  type TEscrowPaymentAsset,
} from "@/core/stellar/payment-assets";
import { getSmartAccountKit } from "@/core/stellar/smart-account-kit";
import {
  isPendingStellarTransactionError,
  normalizeStellarError,
} from "@/core/stellar/transaction";
import { getWalletNetworkMismatchMessage, isWalletOnConfiguredNetwork } from "@/core/wallet/config";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import {
  getEscrowActionGuard,
  type TEscrowActionGuardAction,
} from "@/features/marketplace/lib/escrow-action-guards";
import { mapStellarPhaseToMarketplaceProgress } from "@/features/marketplace/lib/escrow-progress";
import { isSameWallet } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { useAction, useMutation } from "convex/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { IPasskeyEscrowExecutionReadiness } from "@/core/stellar/passkeySmartAccountExecutor";
import type { TStellarExecutionPhase } from "@/core/stellar/transaction";
import type { TActorRole, TMarketplaceEscrowProgress } from "@/features/marketplace/types";
import type { TConvexDoc } from "@repo/convex-client";

type TEscrowAction = TEscrowActionGuardAction;

type TEscrowActionState = {
  pendingAction: TEscrowAction | null;
  error: string | null;
  success: string | null;
  txHash: string | null;
  progress: TMarketplaceEscrowProgress | null;
};

type TSyncEscrowStatusResult = {
  readonly ok: boolean;
  readonly newStatus?: string;
  readonly reason?: string;
};

function detectRole(
  connectedWallet: string | null,
  job: TConvexDoc<"jobs">,
  applications: TConvexDoc<"applications">[],
): TActorRole {
  if (!connectedWallet) {
    return "guest";
  }

  if (isSameWallet(connectedWallet, job.clientWallet)) {
    return "client";
  }

  if (isSameWallet(connectedWallet, job.selectedFreelancerWallet ?? null)) {
    return "selectedFreelancer";
  }

  const isApplicant = applications.some((application) =>
    isSameWallet(application.freelancerWallet, connectedWallet),
  );

  return isApplicant ? "applicant" : "other";
}

function createClientRequestId(action: TEscrowAction, jobId: string): string {
  const uniqueId =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return `${action}:${jobId}:${uniqueId}`;
}

function getEscrowIdOrThrow(escrow: TConvexDoc<"escrows"> | null | undefined): string {
  if (!escrow?.escrowId) {
    throw new Error("This payment hold is missing its Stellar ID. Refresh the page.");
  }

  return escrow.escrowId;
}

function isInvalidEscrowStatusError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /\bInvalidStatus\b|invalid status|Error\(Contract,\s*#6\)/i.test(message);
}

function requireRating(rating: number): void {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("Release rating must be a whole number from 1 to 5.");
  }
}

function getTransactionFeeMetadata(
  walletType: "external_wallet" | "passkey_smart_account",
  readiness: IPasskeyEscrowExecutionReadiness | null,
): {
  feePath: "external_wallet" | "relayer" | "classic_source_account";
  sourceAccount?: string;
} {
  if (walletType === "external_wallet") {
    return { feePath: "external_wallet" };
  }

  return {
    feePath: readiness?.feePath === "relayer" ? "relayer" : "classic_source_account",
    ...(readiness?.classicSourceAddress ? { sourceAccount: readiness.classicSourceAddress } : {}),
  };
}

async function assertSufficientEscrowAssetBalance(input: {
  readonly activeWalletAddress: string;
  readonly activeWalletType: "external_wallet" | "passkey_smart_account";
  readonly config: ReturnType<typeof getRequiredEscrowActionConfig>;
  readonly escrowAsset: TEscrowPaymentAsset;
  readonly amount: number | string;
}): Promise<void> {
  const requiredBalance = parseEscrowAssetAmount(input.escrowAsset, input.amount);
  const escrowTokenBalance = await getTokenBalanceOnChain({
    rpcUrl: input.config.rpcUrl,
    networkPassphrase: input.config.networkPassphrase,
    tokenContractId: input.escrowAsset.tokenContractId,
    sourceAddress:
      input.activeWalletType === "passkey_smart_account"
        ? getSmartAccountKit().deployerPublicKey
        : input.activeWalletAddress,
    walletAddress: input.activeWalletAddress,
  });

  if (escrowTokenBalance >= requiredBalance) {
    return;
  }

  throw new Error(
    input.activeWalletType === "passkey_smart_account"
      ? `Your passkey smart account does not have enough ${input.escrowAsset.symbol}.`
      : `You need more ${input.escrowAsset.symbol} before creating or funding this escrow.`,
  );
}

export function useEscrowActions({
  job,
  escrow,
  applications,
}: {
  job: TConvexDoc<"jobs">;
  escrow: TConvexDoc<"escrows"> | null | undefined;
  applications: TConvexDoc<"applications">[];
}) {
  const { address, walletState, signTransaction } = useWallet();
  const walletIdentity = useHighrableWalletIdentity();
  const createTransaction = useMutation(api.transactions.createTransaction);
  const updateTransactionStatus = useMutation(api.transactions.updateTransactionStatus);
  const createEscrowRecord = useMutation(api.escrows.createEscrowRecord);
  const updateEscrowStatus = useMutation(api.escrows.updateEscrowStatus);
  const createReputationRecord = useMutation(api.reputation.createReputationRecord);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const syncEscrowStatusAction = useAction((api as any).sync.syncEscrowStatus);
  const [state, setState] = useState<TEscrowActionState>({
    pendingAction: null,
    error: null,
    success: null,
    txHash: null,
    progress: null,
  });

  const role = useMemo(
    () => detectRole(walletIdentity.walletAddress, job, applications),
    [applications, job, walletIdentity.walletAddress],
  );
  const isPending = state.pendingAction !== null;
  const txExplorerUrl = state.txHash ? getTxExplorerUrl(state.txHash) : null;
  const activeWalletAddress = walletIdentity.walletAddress;
  const activeWalletType = walletIdentity.walletType ?? "external_wallet";
  const actionContextKey = `${job._id}:${activeWalletAddress ?? ""}:${walletIdentity.walletType ?? ""}:${walletIdentity.isConnected}:${walletIdentity.canSignEscrowTransactions}:${walletState.isTestnet}:${walletState.isFunded}:${walletState.canWriteContracts}`;
  const actionContextRef = useRef(actionContextKey);
  const mountedRef = useRef(false);
  const activeActionRef = useRef(false);
  const actionAttemptRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      actionAttemptRef.current += 1;
    };
  }, []);

  useLayoutEffect(() => {
    if (actionContextRef.current !== actionContextKey) {
      actionAttemptRef.current += 1;
    }
    actionContextRef.current = actionContextKey;
    setState((current) => (current.progress ? { ...current, progress: null } : current));
  }, [actionContextKey]);

  const validateBaseAction = useCallback(
    async (action: TEscrowAction) => {
      const config = getRequiredEscrowActionConfig();
      let passkeyReadiness: IPasskeyEscrowExecutionReadiness | null = null;

      if (!activeWalletAddress || !walletIdentity.isConnected) {
        throw new Error("Connect a Stellar wallet or passkey account first.");
      }

      if (walletIdentity.walletType === "passkey_smart_account") {
        passkeyReadiness = await getPasskeyEscrowExecutionReadiness();
        if (!passkeyReadiness.canExecute) {
          throw new Error(
            passkeyReadiness.reason ??
              "Network fees for passkey accounts aren't set up yet. Contact support.",
          );
        }
      } else {
        if (!address || !walletState.isConnected) {
          throw new Error("Connect a Stellar wallet first.");
        }

        if (!isWalletOnConfiguredNetwork(walletState)) {
          throw new Error(getWalletNetworkMismatchMessage("using payment hold actions"));
        }

        if (walletState.isFunded === false) {
          throw new Error(
            "Add free test XLM to your account first. Use Fund Testnet Account in the wallet menu.",
          );
        }
      }

      if (!job.clientWallet) {
        throw new Error("Job is missing the client wallet.");
      }

      const actionRequiresSelectedFreelancer =
        action === "create_escrow" ||
        action === "submit_work" ||
        action === "release_payment" ||
        action === "mark_disputed";

      if (actionRequiresSelectedFreelancer && !job.selectedFreelancerWallet) {
        throw new Error("Choose a freelancer first.");
      }

      const escrowAsset = requireSupportedEscrowAsset(job.asset);

      if (!job.jobHash) {
        throw new Error("This job is missing its payment hold reference. Refresh the page.");
      }

      const guardResult = getEscrowActionGuard({
        action,
        role,
        job,
        escrow,
        wallet: {
          isConnected: walletIdentity.isConnected,
          isOnConfiguredNetwork:
            walletIdentity.walletType === "passkey_smart_account"
              ? true
              : isWalletOnConfiguredNetwork(walletState),
          isFunded:
            walletIdentity.walletType === "passkey_smart_account" ? null : walletState.isFunded,
          canWriteContracts:
            walletIdentity.walletType === "passkey_smart_account"
              ? true
              : walletState.canWriteContracts,
          writeRestrictionReason: null,
          walletType: walletIdentity.walletType,
        },
      });

      if (!guardResult.canAct) {
        throw new Error(
          guardResult.reason ?? "This payment hold action isn't available right now.",
        );
      }

      return { config, escrowAsset, passkeyReadiness };
    },
    [
      address,
      activeWalletAddress,
      escrow,
      job,
      role,
      walletIdentity.isConnected,
      walletIdentity.walletType,
      walletState.isConnected,
      walletState.canWriteContracts,
      walletState.isFunded,
      walletState.isTestnet,
    ],
  );

  const runEscrowAction = useCallback(
    async (
      action: TEscrowAction,
      callback: (params: {
        clientRequestId: string;
        config: ReturnType<typeof getRequiredEscrowActionConfig>;
        escrowAsset: TEscrowPaymentAsset;
        passkeyReadiness: IPasskeyEscrowExecutionReadiness | null;
        onPhase: (phase: TStellarExecutionPhase) => void;
        onRecovery: () => void;
        onProgress: (progress: TMarketplaceEscrowProgress, txHash?: string) => void;
      }) => Promise<{ txHash: string; success: string }>,
    ): Promise<boolean> => {
      if (activeActionRef.current) {
        return false;
      }

      activeActionRef.current = true;
      const actionAttempt = ++actionAttemptRef.current;
      const actionContext = actionContextRef.current;
      const isCurrentAction = () =>
        mountedRef.current &&
        actionAttemptRef.current === actionAttempt &&
        actionContextRef.current === actionContext;
      let confirmedTxHash: string | undefined;
      const clientRequestId = createClientRequestId(action, job._id);
      setState({
        pendingAction: action,
        error: null,
        success: null,
        txHash: null,
        progress: "preparing",
      });

      try {
        const { config, escrowAsset, passkeyReadiness } = await validateBaseAction(action);
        const escrowId = escrow?.escrowId;
        const feeMetadata = getTransactionFeeMetadata(activeWalletType, passkeyReadiness);

        await createTransaction({
          walletAddress: activeWalletAddress!,
          type: action,
          walletType: activeWalletType,
          network: STELLAR_NETWORK,
          ...feeMetadata,
          clientRequestId,
          ...(escrowId ? { escrowId } : {}),
          jobId: job._id,
          status: "pending",
        });

        const result = await callback({
          clientRequestId,
          config,
          escrowAsset,
          passkeyReadiness,
          onPhase: (phase) => {
            if (isCurrentAction()) {
              setState((current) => ({
                ...current,
                progress: mapStellarPhaseToMarketplaceProgress(phase),
              }));
            }
          },
          onRecovery: () => {
            if (isCurrentAction()) {
              setState((current) => ({ ...current, progress: "recovering_escrow_id" }));
            }
          },
          onProgress: (progress, txHash) => {
            if (progress === "recording" && txHash) {
              confirmedTxHash = txHash;
            }
            if (isCurrentAction()) {
              setState((current) => ({ ...current, progress }));
            }
          },
        });

        const updatedTransaction = await updateTransactionStatus({
          clientRequestId,
          txHash: result.txHash,
          transactionHash: result.txHash,
          status: "success",
        });
        if (!updatedTransaction) {
          throw new Error("The confirmed transaction history row could not be found.");
        }

        if (isCurrentAction()) {
          setState({
            pendingAction: null,
            error: null,
            success: result.success,
            txHash: result.txHash,
            progress: null,
          });
        } else if (mountedRef.current) {
          setState((current) => ({ ...current, pendingAction: null, progress: null }));
        }

        return true;
      } catch (error) {
        const confirmedRecovery = error instanceof EscrowIdRecoveryError && error.chainConfirmed;
        const uncertainRecovery = error instanceof EscrowIdRecoveryError && !error.chainConfirmed;
        if (confirmedRecovery) {
          confirmedTxHash = error.txHash;
        }
        const normalizedError = normalizeStellarError(error);
        const errorMessage = confirmedTxHash
          ? `Stellar confirmed transaction ${confirmedTxHash}, but Highrable couldn't finish saving it. ${normalizedError}`
          : uncertainRecovery
            ? `Stellar has not confirmed transaction ${error.txHash}, and Highrable couldn't find the payment hold yet. The transaction is still pending. Check its status before you try again. ${normalizedError}`
            : normalizedError;
        const failedTxHash =
          typeof error === "object" &&
          error !== null &&
          "txHash" in error &&
          typeof error.txHash === "string"
            ? error.txHash
            : undefined;

        try {
          if (confirmedTxHash) {
            await updateTransactionStatus({
              clientRequestId,
              txHash: confirmedTxHash,
              transactionHash: confirmedTxHash,
              status: "success",
              errorMessage,
            });
          } else {
            await updateTransactionStatus({
              clientRequestId,
              ...(failedTxHash ? { txHash: failedTxHash } : {}),
              ...(failedTxHash ? { transactionHash: failedTxHash } : {}),
              status:
                uncertainRecovery || isPendingStellarTransactionError(error) ? "pending" : "failed",
              errorMessage,
            });
          }
        } catch {
          // The transaction row might not exist if validation failed before creation.
        }

        if (isCurrentAction()) {
          setState({
            pendingAction: null,
            error: errorMessage,
            success: null,
            txHash: confirmedTxHash ?? failedTxHash ?? null,
            progress: null,
          });
        } else if (mountedRef.current) {
          setState((current) => ({ ...current, pendingAction: null, progress: null }));
        }

        return false;
      } finally {
        activeActionRef.current = false;
      }
    },
    [
      address,
      activeWalletAddress,
      activeWalletType,
      createTransaction,
      escrow?.escrowId,
      job._id,
      updateTransactionStatus,
      validateBaseAction,
    ],
  );

  const createEscrow = useCallback(async () => {
    return await runEscrowAction(
      "create_escrow",
      async ({ clientRequestId, config, escrowAsset, onPhase, onRecovery, onProgress }) => {
        if (job.status !== "selected" || escrow) {
          throw new Error("Choose a freelancer before you create the payment hold.");
        }
        await assertSufficientEscrowAssetBalance({
          activeWalletAddress: activeWalletAddress!,
          activeWalletType,
          config,
          escrowAsset,
          amount: job.budget,
        });

        const jobHash = await toBytesN32Hash(job.jobHash);
        const result = await createEscrowOnChain({
          rpcUrl: config.rpcUrl,
          networkPassphrase: config.networkPassphrase,
          escrowContractId: config.escrowContractId,
          sourceAddress: activeWalletAddress!,
          signTransaction,
          walletType: activeWalletType,
          operationId: clientRequestId,
          onPhase,
          onRecovery,
          client: job.clientWallet,
          freelancer: job.selectedFreelancerWallet!,
          asset: escrowAsset.tokenContractId,
          amount: job.budget,
          assetDecimals: escrowAsset.decimals,
          jobHash,
        });

        onProgress("recording", result.txHash);
        await createEscrowRecord({
          jobId: job._id,
          escrowId: result.escrowId,
          clientWallet: job.clientWallet,
          freelancerWallet: job.selectedFreelancerWallet!,
          amount: job.budget,
          asset: escrowAsset.tokenContractId,
          createTxHash: result.txHash,
        });

        return {
          txHash: result.txHash,
          success: `Escrow #${result.escrowId} created on Stellar.`,
        };
      },
    );
  }, [
    activeWalletAddress,
    activeWalletType,
    createEscrowRecord,
    escrow,
    job,
    runEscrowAction,
    signTransaction,
  ]);

  const fundEscrow = useCallback(async () => {
    return await runEscrowAction(
      "fund_escrow",
      async ({ clientRequestId, config, escrowAsset, onPhase, onProgress }) => {
        const escrowId = getEscrowIdOrThrow(escrow);
        if (escrow?.status !== "created") {
          throw new Error("Create the payment hold before you fund it.");
        }

        await assertSufficientEscrowAssetBalance({
          activeWalletAddress: activeWalletAddress!,
          activeWalletType,
          config,
          escrowAsset,
          amount: job.budget,
        });

        let executionPhase: TStellarExecutionPhase | null = null;
        let result: Awaited<ReturnType<typeof fundEscrowOnChain>>;
        try {
          result = await fundEscrowOnChain({
            rpcUrl: config.rpcUrl,
            networkPassphrase: config.networkPassphrase,
            escrowContractId: config.escrowContractId,
            sourceAddress: activeWalletAddress!,
            signTransaction,
            walletType: activeWalletType,
            operationId: clientRequestId,
            onPhase: (phase) => {
              executionPhase = phase;
              onPhase(phase);
            },
            client: job.clientWallet,
            escrowId,
          });
        } catch (error) {
          if (executionPhase !== "simulation" || !isInvalidEscrowStatusError(error)) {
            throw error;
          }

          let syncResult: TSyncEscrowStatusResult | null = null;
          try {
            syncResult = (await syncEscrowStatusAction({
              escrowId,
              expectedEscrowContractId: config.escrowContractId,
              expectedNetworkPassphrase: config.networkPassphrase,
            })) as TSyncEscrowStatusResult;
          } catch {
            // Preserve the simulation failure if status reconciliation is unavailable.
          }

          if (syncResult?.newStatus && syncResult.newStatus !== "created") {
            throw new Error(
              `Nothing was sent, because the payment hold is ${syncResult.newStatus} on Stellar. ${
                syncResult.ok
                  ? "Highrable updated its status."
                  : "Highrable couldn't update its status, so it kept the current one."
              }`,
            );
          }

          if (syncResult?.reason === "contract_config_mismatch") {
            throw new Error(
              "Stellar refused the funding, and Highrable's settings don't match the payment contract. Nothing was sent. Contact support.",
            );
          }

          if (syncResult?.ok && syncResult.newStatus === "created") {
            throw new Error(
              "Stellar refused the funding even though the payment hold is ready. Nothing was sent. Contact support before you try again.",
            );
          }

          throw new Error(
            "Stellar refused the funding, and Highrable couldn't check the payment hold's status. Nothing was sent. Check the payment hold on Stellar before you try again.",
          );
        }

        onProgress("recording", result.txHash);
        await updateEscrowStatus({
          escrowId,
          status: "funded",
          txHash: result.txHash,
          txType: "fund_escrow",
        });

        return {
          txHash: result.txHash,
          success: "Payment secured on Stellar.",
        };
      },
    );
  }, [
    activeWalletAddress,
    activeWalletType,
    escrow,
    job.budget,
    job.clientWallet,
    runEscrowAction,
    signTransaction,
    syncEscrowStatusAction,
    updateEscrowStatus,
  ]);

  const submitWork = useCallback(async () => {
    return await runEscrowAction(
      "submit_work",
      async ({ clientRequestId, config, onPhase, onProgress }) => {
        const escrowId = getEscrowIdOrThrow(escrow);
        if (escrow?.status !== "funded") {
          throw new Error("The payment hold must be funded before work can be sent.");
        }

        const result = await submitWorkOnChain({
          rpcUrl: config.rpcUrl,
          networkPassphrase: config.networkPassphrase,
          escrowContractId: config.escrowContractId,
          sourceAddress: activeWalletAddress!,
          signTransaction,
          walletType: activeWalletType,
          operationId: clientRequestId,
          onPhase,
          freelancer: job.selectedFreelancerWallet!,
          escrowId,
          proofHash: await toBytesN32Hash(`legacy-submit-work:${escrowId}:${job._id}`),
        });

        onProgress("recording", result.txHash);
        await updateEscrowStatus({
          escrowId,
          status: "submitted",
          txHash: result.txHash,
          txType: "submit_work",
        });

        return {
          txHash: result.txHash,
          success: "Work submitted on Stellar.",
        };
      },
    );
  }, [
    activeWalletAddress,
    activeWalletType,
    escrow,
    job.selectedFreelancerWallet,
    runEscrowAction,
    signTransaction,
    updateEscrowStatus,
  ]);

  const approveAndRelease = useCallback(
    async ({ rating, reviewText }: { rating: number; reviewText: string }) => {
      return await runEscrowAction(
        "release_payment",
        async ({ clientRequestId, config, onPhase, onProgress }) => {
          const escrowId = getEscrowIdOrThrow(escrow);
          if (escrow?.status !== "submitted") {
            throw new Error("Work must be sent before the payment can be released.");
          }

          requireRating(rating);

          const normalizedReviewText = reviewText.trim();
          const reviewSource = normalizedReviewText || "Highrable MVP verified review";
          const reviewHash = await toBytesN32Hash(reviewSource);
          const result = await approveAndReleaseOnChain({
            rpcUrl: config.rpcUrl,
            networkPassphrase: config.networkPassphrase,
            escrowContractId: config.escrowContractId,
            sourceAddress: activeWalletAddress!,
            signTransaction,
            walletType: activeWalletType,
            operationId: clientRequestId,
            onPhase,
            client: job.clientWallet,
            escrowId,
            rating,
            reviewHash,
          });

          onProgress("recording", result.txHash);
          await updateEscrowStatus({
            escrowId,
            status: "released",
            txHash: result.txHash,
            txType: "release_payment",
          });

          await createReputationRecord({
            escrowId,
            jobId: job._id,
            clientWallet: job.clientWallet,
            freelancerWallet: job.selectedFreelancerWallet!,
            amount: job.budget,
            rating,
            ...(normalizedReviewText ? { reviewText: normalizedReviewText } : {}),
            reviewHash: bytesToHex(reviewHash),
            txHash: result.txHash,
          });

          return {
            txHash: result.txHash,
            success: "Payment released and reputation recorded.",
          };
        },
      );
    },
    [
      activeWalletAddress,
      activeWalletType,
      createReputationRecord,
      escrow,
      job._id,
      job.budget,
      job.clientWallet,
      job.selectedFreelancerWallet,
      runEscrowAction,
      signTransaction,
      updateEscrowStatus,
    ],
  );

  const cancelEscrow = useCallback(async () => {
    return await runEscrowAction(
      "cancel_escrow",
      async ({ clientRequestId, config, onPhase, onProgress }) => {
        const escrowId = getEscrowIdOrThrow(escrow);
        if (escrow?.status !== "created" && escrow?.status !== "funded") {
          throw new Error("The payment hold can be cancelled only before work is sent.");
        }

        const result = await cancelEscrowOnChain({
          rpcUrl: config.rpcUrl,
          networkPassphrase: config.networkPassphrase,
          escrowContractId: config.escrowContractId,
          sourceAddress: activeWalletAddress!,
          signTransaction,
          walletType: activeWalletType,
          operationId: clientRequestId,
          onPhase,
          client: job.clientWallet,
          escrowId,
        });

        onProgress("recording", result.txHash);
        await updateEscrowStatus({
          escrowId,
          status: "cancelled",
          txHash: result.txHash,
          txType: "cancel_escrow",
        });

        return {
          txHash: result.txHash,
          success: "Payment hold cancelled on Stellar.",
        };
      },
    );
  }, [
    activeWalletAddress,
    activeWalletType,
    escrow,
    job.clientWallet,
    runEscrowAction,
    signTransaction,
    updateEscrowStatus,
  ]);

  const markDisputed = useCallback(async () => {
    return await runEscrowAction(
      "mark_disputed",
      async ({ clientRequestId, config, onPhase, onProgress }) => {
        const escrowId = getEscrowIdOrThrow(escrow);
        if (escrow?.status !== "funded" && escrow?.status !== "submitted") {
          throw new Error(
            "A dispute can be opened only after funding and before the payment is released.",
          );
        }

        const result = await markDisputedOnChain({
          rpcUrl: config.rpcUrl,
          networkPassphrase: config.networkPassphrase,
          escrowContractId: config.escrowContractId,
          sourceAddress: activeWalletAddress!,
          signTransaction,
          walletType: activeWalletType,
          operationId: clientRequestId,
          onPhase,
          caller: activeWalletAddress!,
          escrowId,
        });

        onProgress("recording", result.txHash);
        await updateEscrowStatus({
          escrowId,
          status: "disputed",
          txHash: result.txHash,
          txType: "mark_disputed",
        });

        return {
          txHash: result.txHash,
          success: "Payment hold marked as disputed on Stellar.",
        };
      },
    );
  }, [
    activeWalletAddress,
    activeWalletType,
    escrow,
    runEscrowAction,
    signTransaction,
    updateEscrowStatus,
  ]);

  return {
    ...state,
    isPending,
    role,
    txExplorerUrl,
    createEscrow,
    fundEscrow,
    submitWork,
    approveAndRelease,
    cancelEscrow,
    markDisputed,
  };
}
