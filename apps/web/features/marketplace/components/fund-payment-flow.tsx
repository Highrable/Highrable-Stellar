"use client";

/**
 * Client funding on the job page, in the library's FundPaymentModal.
 *
 * It runs the same two actions as before, each from its own click:
 * 1. "Create Payment Hold" (`createEscrow`), while the job has no hold yet.
 * 2. "Lock the Money" (`fundEscrow`), once the hold exists.
 * Nothing runs on its own and nothing is ever sent twice: an uncertain outcome
 * offers Check Status (the explorer, or a page refresh), never Try Again.
 */

import { XlmToUsdcTopUpPanel } from "@/core/stellar/components/xlm-to-usdc-top-up-panel";
import { stablecoinConfig } from "@/core/stellar/stablecoin-config";
import { TermHint } from "@/features/common/components/term-hint";
import { toFriendlyError } from "@/features/common/lib/friendly-error";
import { MONEY_WORDS } from "@/features/common/lib/money-words";
import { formatAmount } from "@/features/dashboard/lib/format";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { FundPaymentModal } from "@repo/ui/components/highrable/modals/fund-payment-modal";
import { useState } from "react";

import type { TStablecoinReadinessResult } from "@/core/stellar/hooks/use-stablecoin-readiness";
import type { TMarketplaceEscrowProgress } from "@/features/marketplace/types";
import type { TFundPhase } from "@repo/ui/components/highrable/modals/fund-payment-modal";
import type { ITransactionStep } from "@repo/ui/components/highrable/modals/transaction-progress";
import type { ReactNode } from "react";

import { PROGRESS_LABELS } from "./escrow-action-progress";

export type TFundStage = "create" | "lock";

interface IFundPaymentFlowProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** "create" while the job has no payment hold, "lock" once it exists. */
  readonly stage: TFundStage;
  readonly jobTitle: string;
  readonly freelancerName: string;
  readonly amount: number;
  readonly assetSymbol: string;
  readonly assetKind?: string;
  readonly jobAssetContractId: string;
  readonly walletAddress: string | null;
  readonly walletType: "external_wallet" | "passkey_smart_account" | null;
  readonly readiness: TStablecoinReadinessResult;
  /** Why funding can't start (wallet, network, asset, dispute); from the existing guards. */
  readonly blockedReason?: ReactNode;
  readonly pendingAction: string | null;
  readonly progress: TMarketplaceEscrowProgress | null;
  readonly error: string | null;
  readonly txExplorerUrl: string | null;
  readonly createEscrow: () => Promise<boolean>;
  readonly fundEscrow: () => Promise<boolean>;
}

type TLocalPhase = "top-up" | "funded" | "failed" | null;

function toNumber(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function FundPaymentFlow({
  open,
  onOpenChange,
  stage,
  jobTitle,
  freelancerName,
  amount,
  assetSymbol,
  assetKind,
  jobAssetContractId,
  walletAddress,
  walletType,
  readiness,
  blockedReason,
  pendingAction,
  progress,
  error,
  txExplorerUrl,
  createEscrow,
  fundEscrow,
}: IFundPaymentFlowProps) {
  const [localPhase, setLocalPhase] = useState<TLocalPhase>(null);
  const [failedStage, setFailedStage] = useState<TFundStage | null>(null);
  // Step 1 finished but the page hasn't caught up yet: wait instead of offering it again.
  const [createdAwaitingLock, setCreatedAwaitingLock] = useState(false);

  if (stage === "lock" && createdAwaitingLock) setCreatedAwaitingLock(false);

  const isSigning = pendingAction === "create_escrow" || pendingAction === "fund_escrow";
  const phase: TFundPhase = isSigning ? "signing" : (localPhase ?? "review");
  const effectiveStage: TFundStage = createdAwaitingLock ? "lock" : stage;
  const isPasskey = walletType === "passkey_smart_account";

  const run = async () => {
    const runningStage = effectiveStage;
    setLocalPhase(null);
    setFailedStage(null);
    const succeeded = runningStage === "create" ? await createEscrow() : await fundEscrow();
    if (succeeded) {
      if (runningStage === "create") setCreatedAwaitingLock(true);
      else setLocalPhase("funded");
      return;
    }
    setFailedStage(runningStage);
    setLocalPhase("failed");
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      // Reopening starts from the review screen; the funded screen only shows once.
      setLocalPhase(null);
      setFailedStage(null);
    }
    onOpenChange(next);
  };

  const friendly = error ? toFriendlyError(new Error(error), "Funding didn't finish.") : null;
  const signingDetail = progress ? PROGRESS_LABELS[progress] : "Waiting for your wallet…";
  const stepState = (step: TFundStage): ITransactionStep["state"] => {
    if (phase === "funded") return "done";
    if (step === "create" && effectiveStage === "lock") return "done";
    if (phase === "failed" && failedStage === step) {
      // Not confirmed yet is not a failure: it may still go through.
      return friendly?.moneyMoved === "unknown" ? "current" : "failed";
    }
    if (effectiveStage === step) return isSigning ? "current" : "next";
    return "todo";
  };
  const amountLabel = `${formatAmount(amount)} ${assetSymbol}`;
  const steps: ITransactionStep[] = [
    {
      id: "create",
      title: `Step 1 of 2: ${MONEY_WORDS.createHoldStep}`,
      state: stepState("create"),
      detail:
        stepState("create") === "done"
          ? "Done. The payment hold is set up for this job."
          : isSigning && effectiveStage === "create"
            ? signingDetail
            : stepState("create") === "current"
              ? "Not confirmed by Stellar yet."
              : "Sets up the payment hold for this job.",
    },
    {
      id: "lock",
      title: `Step 2 of 2: ${MONEY_WORDS.lockMoneyStep}`,
      state: stepState("lock"),
      detail:
        phase === "funded"
          ? `Done. ${amountLabel} is in the payment hold.`
          : isSigning && effectiveStage === "lock"
            ? signingDetail
            : stepState("lock") === "current"
              ? "Not confirmed by Stellar yet."
              : `Moves ${amountLabel} into the payment hold.`,
    },
  ];

  const failure =
    phase === "failed"
      ? {
          title: friendly?.title ?? "Funding Didn't Finish",
          description: (
            <>
              {friendly?.description ?? "The page changed before funding finished."}
              {friendly?.fix ? ` ${friendly.fix}` : ""}
            </>
          ),
          uncertain: friendly?.moneyMoved === "unknown",
        }
      : undefined;

  const balanceAmount = toNumber(readiness.balanceDisplay);
  const balance =
    balanceAmount !== null && readiness.hasSufficientBalance !== null
      ? {
          amount: formatAmount(balanceAmount),
          enough: readiness.hasSufficientBalance,
          shortBy:
            toNumber(readiness.deficitDisplay) !== null
              ? formatAmount(toNumber(readiness.deficitDisplay)!)
              : undefined,
        }
      : undefined;

  const readinessIssue = readiness.error
    ? `Couldn't check your ${assetSymbol} balance. ${readiness.error} Use Refresh to try again.`
    : null;
  const waitingIssue = createdAwaitingLock && stage === "create" ? "Getting step 2 ready…" : null;
  const effectiveBlocked = blockedReason ?? readinessIssue ?? waitingIssue ?? undefined;

  const description =
    effectiveStage === "create" ? (
      <>
        Set the money aside so {freelancerName} can start.{" "}
        <TermHint term="twoApprovals">You&apos;ll approve twice in your wallet</TermHint>: once to
        set up the payment hold, once to move the money into it.
      </>
    ) : (
      "The payment hold is set up. One more approval moves the money into it."
    );

  const notice = (
    <div className="grid gap-3">
      <Notice tone="info">
        The money waits in a Stellar smart contract, not with Highrable. It goes to {freelancerName}{" "}
        when you approve the work, or is returned or split under the cancellation and dispute rules.{" "}
        <TermHint term="paymentHold">What&apos;s a payment hold?</TermHint>
      </Notice>
      {assetKind === "native_xlm" ? (
        <Notice tone="warning">
          This job is paid in XLM, whose price goes up and down. Its dollar value when paid out may
          differ from today.
        </Notice>
      ) : null}
      <p className="m-0 text-body-sm text-ink-2">
        {isPasskey
          ? "Your device will ask you to approve with your passkey."
          : "Your wallet (Freighter or WalletConnect) will ask you to approve."}
      </p>
    </div>
  );

  return (
    <FundPaymentModal
      open={open}
      onOpenChange={handleOpenChange}
      phase={phase}
      jobTitle={jobTitle}
      freelancerName={freelancerName}
      amount={formatAmount(amount)}
      asset={assetSymbol}
      feeNote={<TermHint term="networkFee">Small, paid in XLM</TermHint>}
      balance={balance}
      steps={steps}
      error={failure}
      fundLabel={
        effectiveStage === "create" ? MONEY_WORDS.createHoldStep : MONEY_WORDS.lockMoneyStep
      }
      description={description}
      blockedReason={effectiveBlocked}
      notice={notice}
      onRefreshBalance={() => void readiness.refresh()}
      isRefreshingBalance={readiness.isLoading}
      onFund={() => void run()}
      onRetry={() => void run()}
      onCheckStatus={() => {
        if (txExplorerUrl) window.open(txExplorerUrl, "_blank", "noopener,noreferrer");
        else window.location.reload();
      }}
      onTopUp={assetKind === "stablecoin" ? () => setLocalPhase("top-up") : undefined}
      topUpContent={
        <XlmToUsdcTopUpPanel
          walletAddress={walletAddress}
          walletType={walletType}
          missingUsdcAmount={readiness.deficitDisplay}
          usdcBalance={readiness.balanceDisplay}
          jobAssetContractId={jobAssetContractId || stablecoinConfig.tokenContractId}
          onRefreshBalance={readiness.refresh}
          canFundEscrow={false}
          isFundEscrowPending={pendingAction === "fund_escrow"}
        />
      }
      onBackFromTopUp={() => {
        void readiness.refresh();
        setLocalPhase(null);
      }}
      onViewReceipt={
        txExplorerUrl
          ? () => window.open(txExplorerUrl, "_blank", "noopener,noreferrer")
          : undefined
      }
      onBackToJob={() => handleOpenChange(false)}
    />
  );
}
