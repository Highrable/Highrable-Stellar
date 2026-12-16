"use client";

/**
 * Release Payment: the client's final confirmation before the payment hold
 * pays the freelancer. Used by quick jobs and by each milestone.
 *
 * - Review: who gets what, "This can't be undone", a star rating and optional
 *   feedback (same rules as before: 1 to 5 stars, up to 1,000 characters).
 * - While the wallet is open the window can't be closed by accident.
 * - Success: "Payment Released" and what happens next, when `onConfirm`
 *   resolves `true`.
 * - Failure: a friendly message. If Stellar hasn't confirmed, it offers Check
 *   Status instead of Release Payment, so nothing is sent twice.
 *
 * It only shows the existing action (`approveAndRelease`); nothing else runs.
 */

import { formatTokenAmount } from "@/core/stellar/amounts";
import { formatAssetLabel } from "@/core/stellar/assets";
import { getEscrowAssetByContractId } from "@/core/stellar/payment-assets";
import { stablecoinConfig } from "@/core/stellar/stablecoin-config";
import { sanitizeMultilineInput } from "@/features/common";
import { TermHint } from "@/features/common/components/term-hint";
import { toFriendlyError } from "@/features/common/lib/friendly-error";
import { MONEY_WORDS } from "@/features/common/lib/money-words";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { Field } from "@repo/ui/components/highrable/core/field";
import { MoneySummary } from "@repo/ui/components/highrable/core/money-summary";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Outcome } from "@repo/ui/components/highrable/core/outcome";
import { TextArea } from "@repo/ui/components/highrable/forms/text-input";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { Star } from "lucide-react";
import { useState } from "react";
import { z } from "zod";

const REVIEW_MAX = 1000;

const RELEASE_REVIEW_SCHEMA = z.object({
  rating: z
    .number()
    .int()
    .min(1, "Choose a rating from 1 to 5 stars.")
    .max(5, "Choose a rating from 1 to 5 stars."),
  reviewText: z
    .string()
    .transform(sanitizeMultilineInput)
    .pipe(z.string().max(REVIEW_MAX, "Keep feedback under 1,000 characters.")),
});

type TReleasePaymentInput = {
  rating: number;
  reviewText: string;
};

const RATING_WORDS = ["", "Poor", "Fair", "Good", "Very Good", "Excellent"] as const;

interface IReleasePaymentDialogProps {
  readonly isOpen: boolean;
  readonly isSubmitting: boolean;
  readonly jobTitle: string;
  readonly freelancerWallet: string;
  /** Display name; falls back to the short wallet address. */
  readonly freelancerName?: string;
  readonly amount: number;
  readonly asset: string;
  /** The latest action error; shown only after a release attempt from this window fails. */
  readonly errorMessage: string | null;
  /** What the wallet or network is doing right now, e.g. "Submitting to Stellar…". */
  readonly progressLabel?: string | null;
  readonly txExplorerUrl?: string | null;
  readonly onOpenChange: (isOpen: boolean) => void;
  /** Resolves `true` when the payment was released. */
  readonly onConfirm: (input: TReleasePaymentInput) => Promise<boolean>;
}

export function ReleasePaymentDialog({
  isOpen,
  isSubmitting,
  jobTitle,
  freelancerWallet,
  freelancerName,
  amount,
  asset,
  errorMessage,
  progressLabel,
  txExplorerUrl,
  onOpenChange,
  onConfirm,
}: IReleasePaymentDialogProps) {
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [attemptFailed, setAttemptFailed] = useState(false);
  const [released, setReleased] = useState(false);
  const [wasOpen, setWasOpen] = useState(isOpen);

  // Each time the window opens it starts fresh.
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) {
      setRating(5);
      setReviewText("");
      setValidationError(null);
      setAttemptFailed(false);
      setReleased(false);
    }
  }

  const escrowAsset = getEscrowAssetByContractId(asset);
  const assetLabel = formatAssetLabel(asset);
  const amountLabel = formatTokenAmount(
    amount,
    assetLabel,
    escrowAsset?.decimals ?? stablecoinConfig.decimals,
  );
  const amountOnly = amountLabel.replace(new RegExp(`\\s*${assetLabel}$`), "");
  const name = freelancerName?.trim() || shortenWalletAddress(freelancerWallet);

  const friendly =
    attemptFailed && errorMessage
      ? toFriendlyError(new Error(errorMessage), "The payment wasn't released.")
      : null;
  const isUncertain = friendly?.moneyMoved === "unknown";

  const close = () => onOpenChange(false);
  const handleOpenChange = (next: boolean) => {
    if (!next && isSubmitting) return;
    onOpenChange(next);
  };

  const handleRelease = async () => {
    const parsed = RELEASE_REVIEW_SCHEMA.safeParse({ rating, reviewText });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Check the rating and feedback.");
      return;
    }
    setValidationError(null);
    setAttemptFailed(false);
    const succeeded = await onConfirm(parsed.data);
    if (succeeded) setReleased(true);
    else setAttemptFailed(true);
  };

  if (released) {
    return (
      <Modal
        open={isOpen}
        onOpenChange={onOpenChange}
        size="md"
        title={MONEY_WORDS.released}
        hideHeader
        footer={
          <>
            {txExplorerUrl ? (
              <Button
                variant="outline"
                onClick={() => window.open(txExplorerUrl, "_blank", "noopener,noreferrer")}
              >
                View Receipt
              </Button>
            ) : null}
            <Button onClick={close}>Back to Job</Button>
          </>
        }
      >
        <Outcome
          title={MONEY_WORDS.released}
          description={`${amountLabel} was sent to ${name} for ${jobTitle}.`}
          next={[
            `The money is in ${name}'s wallet now.`,
            "Your rating and feedback are saved with the payment record.",
          ]}
        />
      </Modal>
    );
  }

  return (
    <Modal
      open={isOpen}
      onOpenChange={handleOpenChange}
      size="md"
      title={`Release Payment to ${name}?`}
      description="Check the details, then approve once in your wallet."
      dismissible={!isSubmitting}
      footerNote={isSubmitting ? "Keep this window open until it finishes." : undefined}
      footer={
        <>
          <Button variant="outline" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          {isUncertain ? (
            <Button
              onClick={() => {
                if (txExplorerUrl) window.open(txExplorerUrl, "_blank", "noopener,noreferrer");
                else window.location.reload();
              }}
            >
              Check Status
            </Button>
          ) : (
            <Button onClick={() => void handleRelease()} disabled={isSubmitting}>
              {isSubmitting
                ? (progressLabel ?? "Waiting for Your Wallet…")
                : attemptFailed
                  ? "Try Again"
                  : MONEY_WORDS.release}
            </Button>
          )}
        </>
      }
    >
      {friendly ? (
        <Notice tone={isUncertain ? "warning" : "danger"} title={friendly.title}>
          {friendly.description}
          {friendly.fix ? ` ${friendly.fix}` : ""}
        </Notice>
      ) : null}

      <MoneySummary
        rows={[
          { label: "Job", amount: jobTitle },
          { label: "Freelancer", amount: name },
          { label: "Paid In", amount: assetLabel },
          {
            label: <TermHint term="networkFee">Network Fee</TermHint>,
            amount: "Small, paid in XLM",
          },
        ]}
        total={{ label: `${name} Receives`, amount: amountOnly, currency: assetLabel }}
      />

      <Notice tone="warning" title="This Can't Be Undone">
        The money leaves the <TermHint term="paymentHold">payment hold</TermHint> and goes to {name}
        &apos;s wallet. If something is wrong with the work, ask for changes or open a dispute
        instead.
      </Notice>

      <fieldset className="m-0 grid gap-1.5 border-0 p-0" disabled={isSubmitting}>
        <legend className="mb-1.5 p-0 text-label text-ink">Rate {name}&apos;s Work</legend>
        <div className="flex items-center gap-1">
          {[1, 2, 3, 4, 5].map((value) => (
            <label
              key={value}
              className="cursor-pointer rounded-hr-sm p-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent-text/40"
            >
              <input
                type="radio"
                name="release-rating"
                value={value}
                checked={rating === value}
                onChange={() => {
                  setRating(value);
                  setValidationError(null);
                }}
                className="sr-only"
                aria-label={`${value} star${value === 1 ? "" : "s"}, ${RATING_WORDS[value]}`}
              />
              <Star
                aria-hidden="true"
                className={cn(
                  "size-7 transition-colors",
                  value <= rating ? "fill-accent-fill text-accent-text" : "text-line-strong",
                )}
              />
            </label>
          ))}
          <span className="ml-2 text-body-sm text-ink-2" aria-live="polite">
            {RATING_WORDS[rating] ?? ""}
          </span>
        </div>
      </fieldset>

      <Field
        label="Feedback"
        optional
        hint={`Saved with the payment record. ${reviewText.length}/${REVIEW_MAX}`}
        error={validationError ?? undefined}
      >
        <TextArea
          value={reviewText}
          disabled={isSubmitting}
          maxLength={REVIEW_MAX}
          rows={4}
          onChange={(event) => {
            setReviewText(event.target.value);
            setValidationError(null);
          }}
          placeholder={`What was it like working with ${name}?`}
        />
      </Field>
    </Modal>
  );
}
