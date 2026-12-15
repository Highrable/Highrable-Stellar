"use client";

import { formatAssetLabel } from "@/core/stellar/assets";
import { StablecoinBalancePanel } from "@/core/stellar/components/stablecoin-balance-panel";
import { useStablecoinReadiness } from "@/core/stellar/hooks/use-stablecoin-readiness";
import {
  getEscrowAssetByContractId,
  getUnsupportedEscrowAssetMessage,
  isSupportedEscrowAsset,
} from "@/core/stellar/payment-assets";
import {
  hasStablecoinConfig,
  stablecoinConfig,
  validateStablecoinConfig,
} from "@/core/stellar/stablecoin-config";
import { isWalletOnConfiguredNetwork } from "@/core/wallet/config";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { CancelWorkButton } from "@/features/cancellations";
import { VerifiedReviewCard } from "@/features/common/components/reputation/verified-review-card";
import { MONEY_WORDS } from "@/features/common/lib/money-words";
import { DisputeActionGuardNotice, OpenDisputeButton } from "@/features/disputes";
import {
  EscrowActionProgress,
  PROGRESS_LABELS,
} from "@/features/marketplace/components/escrow-action-progress";
import { useMilestoneEscrowActions } from "@/features/marketplace/hooks/use-milestone-escrow-actions";
import { useSyncActions } from "@/features/marketplace/hooks/use-sync-actions";
import { WorkProofSubmissionPanel } from "@/features/work-submissions/components/work-proof-submission-panel";
import { api } from "@repo/convex-client";
import { Button } from "@repo/ui/components/ui/button";
import { useQuery } from "convex/react";
import { useState } from "react";

import type { TMilestoneApplicationGate } from "../types";
import type { TConvexDoc } from "@repo/convex-client";

import { ReleasePaymentDialog } from "./release-payment-dialog";
import { StatusBadge } from "./status-badge";
import { TransactionStatusBanner } from "./transaction-status-banner";
import { TrustSafetyNotice } from "./trust-safety-notice";
import { TrustWarning } from "./trust-warning";

export function MilestoneActionPanel({
  job,
  milestone,
  applicationGate,
  escrow,
  applications,
}: {
  job: TConvexDoc<"jobs">;
  milestone: TConvexDoc<"milestones">;
  applicationGate: TMilestoneApplicationGate;
  escrow: TConvexDoc<"escrows"> | null | undefined;
  applications: TConvexDoc<"applications">[];
}) {
  const [isReleaseDialogOpen, setIsReleaseDialogOpen] = useState(false);
  const { walletState } = useWallet();
  const walletIdentity = useHighrableWalletIdentity();
  const verifiedReviewData = useQuery(
    api.reputation_records.queries.getVerifiedReviewForMilestone,
    milestone._id ? { milestoneId: milestone._id } : "skip",
  );
  const { isSyncing, syncEscrowStatus, syncReputationRecord, syncMessage, syncResult } =
    useSyncActions({ escrow });
  const {
    role,
    isPending,
    pendingAction,
    progress,
    error,
    success,
    txExplorerUrl,
    createEscrow,
    fundEscrow,
    approveAndRelease,
  } = useMilestoneEscrowActions({ job, milestone, escrow, applications });
  const assignedFreelancerUser = useQuery(
    api.users.queries.getUserByWallet,
    milestone.assignedFreelancerWallet
      ? { walletAddress: milestone.assignedFreelancerWallet }
      : "skip",
  );
  const activeDispute = useQuery(
    api.disputes.getActiveDisputeForEscrow,
    escrow && walletIdentity.walletAddress
      ? { escrowId: escrow._id, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  );

  const isStablecoinConfigured = hasStablecoinConfig();
  const stablecoinConfigValidation = validateStablecoinConfig();
  const milestoneEscrowAsset = getEscrowAssetByContractId(milestone.asset);
  const isMilestoneAssetSupported = isSupportedEscrowAsset(milestone.asset);
  const isPasskeyMode = walletIdentity.walletType === "passkey_smart_account";
  const isExternalWalletOnConfiguredNetwork = isWalletOnConfiguredNetwork(walletState);
  const stablecoinReadiness = useStablecoinReadiness({
    walletAddress: walletIdentity.walletAddress,
    requiredAmount: milestone.amount,
    tokenContractId: milestone.asset || stablecoinConfig.tokenContractId,
    asset: milestoneEscrowAsset ?? undefined,
    enabled:
      milestone.status === "escrow_created" &&
      role === "client" &&
      walletIdentity.canSignEscrowTransactions &&
      walletIdentity.isConnected &&
      (isPasskeyMode || isExternalWalletOnConfiguredNetwork),
  });
  const isFundEscrowDisabled =
    isPending ||
    !walletIdentity.canSignEscrowTransactions ||
    role !== "client" ||
    escrow?.status !== "created" ||
    !isMilestoneAssetSupported ||
    stablecoinReadiness.isLoading ||
    stablecoinReadiness.requiredAmountAtomic === null ||
    stablecoinReadiness.error !== null ||
    stablecoinReadiness.hasSufficientBalance === false;
  const reputationRecord = verifiedReviewData?.reputationRecord ?? null;
  const verifiedEscrow = verifiedReviewData?.escrow ?? escrow ?? null;
  const isReleased = milestone.status === "released" || escrow?.status === "released";
  const showPendingVerifiedSync = isReleased && escrow?.status === "released" && !reputationRecord;
  const canShowReleasedWorkSubmission =
    isReleased && Boolean(verifiedEscrow) && (role === "client" || role === "selectedFreelancer");

  const handleConfirmRelease = async ({
    rating,
    reviewText,
  }: {
    rating: number;
    reviewText: string;
  }) => {
    // The window stays open and shows "Payment Released" on success.
    return await approveAndRelease({ rating, reviewText });
  };

  return (
    <div className="space-y-4 rounded-hr-md bg-surface-sunken p-4" aria-busy={isPending}>
      <EscrowActionProgress progress={progress} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-ink">Payment</h4>
        <StatusBadge label={milestone.status} />
      </div>

      {milestone.status === "assigned" ? (
        <TrustSafetyNotice type="selected_unfunded" compact />
      ) : null}
      {milestone.status === "escrow_created" ? (
        <TrustSafetyNotice
          type={role === "client" ? "client_funding" : "selected_unfunded"}
          compact
        />
      ) : null}
      {milestone.status === "funded" || milestone.status === "submitted" ? (
        <div className="space-y-2">
          <TrustSafetyNotice type="verified_funded" compact />
          <p className="text-sm text-success-text">
            Milestone {milestone.order} is verified funded. Other milestones may still be unfunded.
          </p>
        </div>
      ) : null}

      {!isStablecoinConfigured && milestoneEscrowAsset?.kind === "stablecoin" ? (
        <TrustWarning
          message={stablecoinConfigValidation.message ?? "USDC payments aren't set up yet."}
        />
      ) : null}
      {!isMilestoneAssetSupported ? (
        <TrustWarning
          message={milestoneEscrowAsset?.readinessMessage ?? getUnsupportedEscrowAssetMessage()}
        />
      ) : null}
      {milestoneEscrowAsset?.kind === "native_xlm" ? (
        <TrustWarning message="This job is paid in XLM, whose price goes up and down. Its dollar value when paid out may differ from today." />
      ) : null}
      {walletIdentity.walletType ? (
        <p className="rounded-hr-md border border-line bg-surface-sunken px-3 py-2 text-xs text-ink-2">
          {isPasskeyMode
            ? "Your device will ask you to approve with your passkey."
            : "Your wallet (Freighter or WalletConnect) will ask you to approve."}
        </p>
      ) : null}
      {activeDispute ? <DisputeActionGuardNotice /> : null}

      {milestone.status === "open" ? (
        <p className="text-sm text-ink-2">
          {applicationGate.canApply
            ? "Freelancers can apply to this milestone. The client selects one freelancer for this milestone only."
            : applicationGate.message}
        </p>
      ) : null}

      {milestone.status === "assigned" ? (
        <div className="space-y-3">
          {role === "client" ? (
            <Button
              type="button"
              disabled={isPending || escrow !== null || !walletIdentity.canSignEscrowTransactions}
              onClick={() => void createEscrow()}
              className="disabled:opacity-60"
            >
              {pendingAction === "create_escrow" ? "Creating Payment Hold…" : "Create Payment Hold"}
            </Button>
          ) : (
            <p className="text-sm text-warning-text">
              You were chosen. Wait until this milestone's payment hold is funded before you start.
            </p>
          )}
        </div>
      ) : null}

      {milestone.status === "escrow_created" && escrow?.status === "created" ? (
        <div className="space-y-3">
          {role === "client" ? (
            <>
              <StablecoinBalancePanel
                walletAddress={walletIdentity.walletAddress}
                requiredAmount={milestone.amount}
                tokenContractId={milestone.asset || stablecoinConfig.tokenContractId}
                asset={milestoneEscrowAsset ?? undefined}
                enabled
                readinessState={stablecoinReadiness}
                isRefreshDisabled={isPending}
              />
              {stablecoinReadiness.hasSufficientBalance === false ? (
                <TrustWarning
                  message={`Insufficient ${milestoneEscrowAsset?.symbol ?? stablecoinConfig.symbol} balance. Add at least ${stablecoinReadiness.deficitDisplay ?? "0"} ${milestoneEscrowAsset?.symbol ?? stablecoinConfig.symbol}.`}
                />
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={isFundEscrowDisabled}
                  onClick={() => void fundEscrow()}
                  className="disabled:opacity-60"
                >
                  {pendingAction === "fund_escrow" ? "Funding..." : "Fund Milestone"}
                </Button>
                <CancelWorkButton job={job} milestone={milestone} escrow={escrow} />
              </div>
            </>
          ) : (
            <p className="text-sm text-warning-text">
              The payment hold is set up but not funded. Don't start this milestone yet.
            </p>
          )}
        </div>
      ) : null}

      {milestone.status === "funded" && escrow?.status === "funded" ? (
        <div className="space-y-3">
          {role === "selectedFreelancer" ? (
            <div className="space-y-3">
              <WorkProofSubmissionPanel job={job} milestone={milestone} escrow={escrow} />
              <OpenDisputeButton
                job={job}
                milestone={milestone}
                escrow={escrow}
                parentType="milestone"
                parentId={milestone._id}
                disabled={isPending || !walletIdentity.canSignEscrowTransactions}
                className="border-danger-line text-danger-text hover:bg-danger-soft"
              />
            </div>
          ) : null}
          {role === "client" ? (
            <div className="space-y-3">
              <WorkProofSubmissionPanel job={job} milestone={milestone} escrow={escrow} />
              <CancelWorkButton job={job} milestone={milestone} escrow={escrow} />
            </div>
          ) : null}
          {role !== "selectedFreelancer" && role !== "client" ? (
            <p className="text-sm text-ink-2">Waiting for freelancer submission.</p>
          ) : null}
        </div>
      ) : null}

      {milestone.status === "submitted" && escrow?.status === "submitted" ? (
        <div className="space-y-3">
          <WorkProofSubmissionPanel job={job} milestone={milestone} escrow={escrow} />
          {role === "client" ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={isPending || !walletIdentity.canSignEscrowTransactions}
                onClick={() => setIsReleaseDialogOpen(true)}
                className="disabled:opacity-60"
              >
                {MONEY_WORDS.release}
              </Button>
              <OpenDisputeButton
                job={job}
                milestone={milestone}
                escrow={escrow}
                parentType="milestone"
                parentId={milestone._id}
                disabled={isPending || !walletIdentity.canSignEscrowTransactions}
                className="border-danger-line text-danger-text hover:bg-danger-soft"
              />
            </div>
          ) : (
            <p className="text-sm text-ink-2">Waiting for client approval.</p>
          )}
        </div>
      ) : null}

      {isReleased && verifiedEscrow ? (
        <div className="space-y-3">
          <p className="text-sm font-medium text-success-text">Milestone paid.</p>
          {canShowReleasedWorkSubmission ? (
            <WorkProofSubmissionPanel job={job} milestone={milestone} escrow={verifiedEscrow} />
          ) : null}
          {reputationRecord ? (
            <VerifiedReviewCard
              jobTitle={`${job.title} - ${milestone.title}`}
              escrowId={verifiedEscrow.escrowId}
              clientWallet={verifiedEscrow.clientWallet}
              freelancerWallet={verifiedEscrow.freelancerWallet ?? ""}
              amount={verifiedEscrow.amount}
              asset={verifiedEscrow.asset}
              rating={reputationRecord.rating}
              reviewText={reputationRecord.reviewText}
              reviewHash={reputationRecord.reviewHash}
              txHash={reputationRecord.txHash ?? verifiedEscrow.releaseTxHash}
              compact
              completionType="milestone"
            />
          ) : null}
          {showPendingVerifiedSync ? (
            <Button
              type="button"
              variant="secondary"
              disabled={isSyncing}
              onClick={() => void syncReputationRecord()}
              className="h-8 px-3 py-1.5 text-xs"
            >
              {isSyncing ? "Refreshing…" : "Refresh Review Record"}
            </Button>
          ) : null}
        </div>
      ) : null}

      {milestone.status === "cancelled" ? (
        <p className="text-sm text-ink-2">Milestone cancelled.</p>
      ) : null}
      {milestone.status === "disputed" ? (
        <p className="text-sm text-danger-text">
          This milestone is in a dispute. A Highrable reviewer will look at the case.
        </p>
      ) : null}

      {escrow ? (
        <div className="border-t border-border/60 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-ink-3">
              Escrow #{escrow.escrowId} · {formatAssetLabel(escrow.asset)}
            </p>
            <Button
              type="button"
              variant="secondary"
              disabled={isSyncing}
              onClick={() => void syncEscrowStatus()}
              className="h-8 px-3 py-1.5 text-xs"
            >
              {isSyncing ? "Refreshing…" : "Refresh Review Record"}
            </Button>
          </div>
          {syncMessage ? (
            <p
              className={`mt-2 text-xs ${syncResult?.ok ? "text-success-text" : "text-danger-text"}`}
            >
              {syncMessage}
            </p>
          ) : null}
        </div>
      ) : null}

      <TransactionStatusBanner error={error} success={success} txExplorerUrl={txExplorerUrl} />

      <ReleasePaymentDialog
        isOpen={isReleaseDialogOpen}
        onOpenChange={setIsReleaseDialogOpen}
        onConfirm={handleConfirmRelease}
        isSubmitting={isPending && pendingAction === "release_payment"}
        jobTitle={`${job.title} - ${milestone.title}`}
        freelancerWallet={milestone.assignedFreelancerWallet ?? ""}
        freelancerName={assignedFreelancerUser?.name ?? undefined}
        progressLabel={
          pendingAction === "release_payment" && progress ? PROGRESS_LABELS[progress] : null
        }
        txExplorerUrl={txExplorerUrl}
        amount={milestone.amount}
        asset={milestone.asset}
        errorMessage={error}
      />
    </div>
  );
}
