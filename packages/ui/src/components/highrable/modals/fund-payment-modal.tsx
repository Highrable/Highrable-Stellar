"use client";

/**
 * FundPaymentModal: the one place a client sets money aside for a job. It
 * will replace today's "Payment Steps" popup (Step 5). It is presentational:
 * the existing escrow hooks still make the same contract calls (create the
 * payment hold, then lock the money); this only shows them.
 *
 * Phases, driven by the parent:
 * 1. `review`: MoneySummary, a balance check, one plain-words Notice. If the
 *    balance is short, a "Convert XLM to USDC" button (`onTopUp`) and the
 *    main button is disabled. Says up front you approve twice in your wallet.
 * 2. `signing`: TransactionProgress with the parent's steps. Close is
 *    disabled; the footer says "Keep this window open until it finishes."
 * 3. `funded`: Outcome "Payment Secured", What Happens Next, View Receipt and
 *    Back to Job.
 * 4. `failed`: the steps with the failed one marked, a danger Notice saying
 *    whether money moved, and "Try Again" (`onRetry`), or "Check Status"
 *    (`onCheckStatus`) when the outcome is `uncertain`. Nothing is ever sent
 *    again automatically; both only run when the person clicks.
 * `top-up`: renders `topUpContent` (the existing swap UI) inside this modal.
 *
 * Two-click funding: when the parent runs the two wallet approvals as separate
 * clicks, pass `steps` (shown on the review screen too), `fundLabel` for the
 * current click ("Create Payment Hold", then "Lock the Money") and
 * `description`. `blockedReason` explains why the main button is disabled.
 */

import { AlertTriangle, Check } from "lucide-react";

import type { ITransactionStep } from "./transaction-progress";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";
import { MoneySummary } from "../core/money-summary";
import { Notice } from "../core/notice";
import { Outcome } from "../core/outcome";
import { Modal } from "./modal";
import { TransactionProgress } from "./transaction-progress";

export type TFundPhase = "review" | "top-up" | "signing" | "funded" | "failed";

interface IFundPaymentModalProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly phase: TFundPhase;
  readonly jobTitle: string;
  readonly freelancerName: string;
  /** Formatted amount, e.g. "1,250.00". */
  readonly amount: string;
  readonly asset?: string;
  /** Who pays the network fee, in plain words. */
  readonly feeNote?: ReactNode;
  /** Wallet balance in `asset`; omit while it is loading. */
  readonly balance?: {
    readonly amount: string;
    readonly enough: boolean;
    /** Formatted shortfall when not enough, e.g. "40.00". */
    readonly shortBy?: string;
  };
  readonly steps?: readonly ITransactionStep[];
  readonly error?: {
    readonly title: ReactNode;
    readonly description: ReactNode;
    /** We don't know if it went through: offer Check Status, never resend. */
    readonly uncertain?: boolean;
  };
  readonly onFund: () => void;
  readonly onRetry?: () => void;
  readonly onCheckStatus?: () => void;
  readonly onTopUp?: () => void;
  readonly topUpContent?: ReactNode;
  readonly onBackFromTopUp?: () => void;
  readonly onViewReceipt?: () => void;
  readonly onBackToJob?: () => void;
  /** Main button on the review screen. Defaults to "Fund Payment". */
  readonly fundLabel?: string;
  /** Replaces the review screen's default description. */
  readonly description?: ReactNode;
  /** Why funding can't start yet; shown as a warning and disables the main button. */
  readonly blockedReason?: ReactNode;
  /** Replaces the default info notice on the review screen. */
  readonly notice?: ReactNode;
  /** Shows a Refresh Balance button beside the balance. */
  readonly onRefreshBalance?: () => void;
  readonly isRefreshingBalance?: boolean;
}

export function FundPaymentModal({
  open,
  onOpenChange,
  phase,
  jobTitle,
  freelancerName,
  amount,
  asset = "USDC",
  feeNote = "Paid by your wallet in XLM",
  balance,
  steps = [],
  error,
  onFund,
  onRetry,
  onCheckStatus,
  onTopUp,
  topUpContent,
  onBackFromTopUp,
  onViewReceipt,
  onBackToJob,
  fundLabel = "Fund Payment",
  description,
  blockedReason,
  notice,
  onRefreshBalance,
  isRefreshingBalance = false,
}: IFundPaymentModalProps) {
  const close = () => onOpenChange(false);
  const short = balance ? !balance.enough : false;

  if (phase === "signing") {
    return (
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="lg"
        title="Funding Payment"
        description="Approve each step when your wallet asks."
        dismissible={false}
        footerNote="Keep this window open until it finishes."
      >
        <TransactionProgress steps={steps} label="Funding progress" />
      </Modal>
    );
  }

  if (phase === "funded") {
    return (
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="lg"
        title="Payment Secured"
        hideHeader
        footer={
          <>
            {onViewReceipt ? (
              <Button variant="outline" onClick={onViewReceipt}>
                View Receipt
              </Button>
            ) : null}
            <Button onClick={onBackToJob ?? close}>Back to Job</Button>
          </>
        }
      >
        <Outcome
          title="Payment Secured"
          description={`${amount} ${asset} is on hold for ${jobTitle}.`}
          next={[
            `${freelancerName} is told they can start work.`,
            "When the work is handed in, you review it on the job page.",
            "You release the payment when you're happy with it.",
          ]}
        />
      </Modal>
    );
  }

  if (phase === "failed") {
    return (
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="lg"
        title="Funding Payment"
        footer={
          <>
            <Button variant="outline" onClick={close}>
              Close
            </Button>
            {error?.uncertain ? (
              onCheckStatus ? (
                <Button onClick={onCheckStatus}>Check Status</Button>
              ) : null
            ) : onRetry ? (
              <Button onClick={onRetry}>Try Again</Button>
            ) : null}
          </>
        }
      >
        {steps.length > 0 ? <TransactionProgress steps={steps} label="Funding progress" /> : null}
        {error ? (
          <Notice tone={error.uncertain ? "warning" : "danger"} title={error.title}>
            {error.description}
          </Notice>
        ) : null}
      </Modal>
    );
  }

  if (phase === "top-up") {
    return (
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        size="lg"
        title="Convert XLM to USDC"
        description="Get enough USDC, then come back to fund the payment."
        footer={
          <Button variant="outline" onClick={onBackFromTopUp}>
            Back
          </Button>
        }
      >
        {topUpContent}
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title="Fund Payment"
      description={
        description ??
        (short
          ? `Set the money aside so ${freelancerName} can start.`
          : `Set the money aside so ${freelancerName} can start. You approve this twice in your wallet.`)
      }
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={onFund} disabled={!balance || short || Boolean(blockedReason)}>
            {fundLabel}
          </Button>
        </>
      }
    >
      {steps.length > 0 ? <TransactionProgress steps={steps} label="Funding progress" /> : null}
      {short ? null : (
        <MoneySummary
          rows={[
            { label: "Job", amount: jobTitle },
            { label: "Freelancer", amount: freelancerName },
            { label: "Paid In", amount: asset },
            { label: "Network Fee", amount: feeNote },
          ]}
          total={{ label: "You Set Aside", amount, currency: asset }}
        />
      )}
      {balance ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 rounded-hr-md border px-4 py-3 text-body-sm",
            short ? "border-warning-line bg-warning-soft" : "border-success-line bg-success-soft",
          )}
        >
          <span className="flex min-w-0 flex-[1_1_180px] items-center gap-2 text-ink">
            {short ? (
              <AlertTriangle
                className="size-[18px] flex-none text-warning-text"
                aria-hidden="true"
              />
            ) : (
              <Check
                className="size-3.5 flex-none text-success-text"
                strokeWidth={2.5}
                aria-hidden="true"
              />
            )}
            {short
              ? `You need ${balance.shortBy ?? "more"} more ${asset}`
              : "Your balance is enough"}
          </span>
          <span className="ml-auto flex items-center gap-2">
            <strong className="whitespace-nowrap tabular-nums">
              <span className="sr-only">Your balance: </span>
              {balance.amount} {asset}
            </strong>
            {onRefreshBalance ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={onRefreshBalance}
                disabled={isRefreshingBalance}
              >
                {isRefreshingBalance ? "Refreshing…" : "Refresh"}
              </Button>
            ) : null}
          </span>
        </div>
      ) : null}
      {blockedReason ? <Notice tone="warning">{blockedReason}</Notice> : null}
      {short ? (
        <>
          <p className="m-0 text-body-sm text-ink-2">
            You can swap some of your XLM for USDC here, then come back to this step.
          </p>
          {onTopUp ? (
            <Button variant="outline" className="justify-self-start" onClick={onTopUp}>
              Convert XLM to USDC
            </Button>
          ) : null}
        </>
      ) : notice !== undefined ? (
        notice
      ) : (
        <Notice tone="info">
          The money waits in a Stellar smart contract, not with Highrable. It goes to{" "}
          {freelancerName} when you approve the work, or is returned or split under the cancellation
          and dispute rules.
        </Notice>
      )}
    </Modal>
  );
}
