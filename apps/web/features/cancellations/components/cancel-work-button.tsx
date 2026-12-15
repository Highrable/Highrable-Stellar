"use client";

import { getRequiredEscrowActionConfig } from "@/core/config/stellar-contracts";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { sanitizeMultilineInput, showWarningToast } from "@/features/common";
import { isSameWallet } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { TextArea } from "@repo/ui/components/highrable/forms/text-input";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { SafetyInfoDisclosure } from "@repo/ui/components/highrable/safety-info-disclosure";
import { Button } from "@repo/ui/components/ui/button";
import { Checkbox } from "@repo/ui/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { useMutation, useQuery } from "convex/react";
import { ArrowUpRight, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import React from "react";

import type { TConvexDoc } from "@repo/convex-client";

import { useCancellationActions } from "../hooks/use-cancellation-actions";
import {
  CancellationAgreementContext,
  CancellationEligibilityNotice,
  CancellationTimeline,
  FreelancerCancellationResponsePanel,
} from "./cancellation-panels";
import { CancellationStatusBadge } from "./cancellation-status-badge";

type TCancellationParentType = "micro_gig" | "milestone" | "escrow" | "job";
type TCancellationReasonCategory =
  | "changed_requirements"
  | "duplicate_work"
  | "freelancer_unresponsive"
  | "missed_deadline"
  | "work_not_started"
  | "scope_issue"
  | "mutual_agreement"
  | "dispute_resolution"
  | "other";

interface ICancelWorkButtonProps {
  readonly job: TConvexDoc<"jobs">;
  readonly milestone?: TConvexDoc<"milestones">;
  readonly escrow: TConvexDoc<"escrows"> | null | undefined;
  readonly className?: string;
  readonly showEligibilityDisclosure?: boolean;
}

const REASON_OPTIONS: Array<{ value: TCancellationReasonCategory; label: string }> = [
  { value: "changed_requirements", label: "Changed Requirements" },
  { value: "duplicate_work", label: "Duplicate Work" },
  { value: "freelancer_unresponsive", label: "Freelancer Unresponsive" },
  { value: "missed_deadline", label: "Missed Deadline" },
  { value: "work_not_started", label: "Work Not Started" },
  { value: "scope_issue", label: "Scope Issue" },
  { value: "mutual_agreement", label: "Mutual Agreement" },
  { value: "dispute_resolution", label: "Dispute Resolution" },
  { value: "other", label: "Other" },
];

function getParent(input: {
  job: TConvexDoc<"jobs">;
  milestone?: TConvexDoc<"milestones">;
  escrow?: TConvexDoc<"escrows"> | null;
}): { parentType: TCancellationParentType; parentId: string } {
  if (input.escrow) {
    return { parentType: "escrow", parentId: input.escrow._id };
  }
  if (input.milestone) {
    return { parentType: "milestone", parentId: input.milestone._id };
  }
  return { parentType: "micro_gig", parentId: input.job._id };
}

function getButtonLabel(eligibility: {
  blocked: boolean;
  canCancelImmediately: boolean;
  requiresFreelancerResponse: boolean;
  suggestedAction: string;
}) {
  if (eligibility.blocked) return "Can't Cancel Now";
  if (eligibility.canCancelImmediately) return "Cancel Payment Hold";
  if (eligibility.requiresFreelancerResponse) return "Ask to Cancel";
  return "Cancel Work";
}

export function CancelWorkButton({
  job,
  milestone,
  escrow,
  className,
  showEligibilityDisclosure = true,
}: ICancelWorkButtonProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const createCancellationRequest = useMutation(api.cancellations.createCancellationRequest);
  const { executeCancellation, isPending, error, success, txExplorerUrl } =
    useCancellationActions();
  const parent = useMemo(() => getParent({ job, milestone, escrow }), [escrow, job, milestone]);
  const isClient = isSameWallet(walletIdentity.walletAddress, job.clientWallet);
  const isFreelancer = isSameWallet(
    walletIdentity.walletAddress,
    escrow?.freelancerWallet ??
      milestone?.assignedFreelancerWallet ??
      job.selectedFreelancerWallet ??
      null,
  );
  const isParticipant = isClient || isFreelancer;
  const eligibility = useQuery(
    api.cancellations.getCancellationEligibility,
    isParticipant
      ? {
          ...parent,
          ...(walletIdentity.walletAddress ? { viewerWallet: walletIdentity.walletAddress } : {}),
        }
      : "skip",
  );
  const activeRequest = useQuery(
    api.cancellations.getActiveCancellationRequestForParent,
    isParticipant && walletIdentity.walletAddress
      ? { ...parent, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  );
  const latestRequest = useQuery(
    api.cancellations.getLatestCancellationRequestForParent,
    isParticipant && walletIdentity.walletAddress
      ? { ...parent, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  );

  const [isOpen, setIsOpen] = useState(false);
  const [isRequestOpen, setIsRequestOpen] = useState(false);
  const [reasonCategory, setReasonCategory] =
    useState<TCancellationReasonCategory>("work_not_started");
  const [reasonText, setReasonText] = useState("");
  const [clientWarningAccepted, setClientWarningAccepted] = useState(false);
  const [proofWarningAccepted, setProofWarningAccepted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const canSubmit =
    isClient &&
    walletIdentity.isConnected &&
    Boolean(eligibility?.canRequest) &&
    clientWarningAccepted &&
    reasonText.trim().length > 0 &&
    (!eligibility?.proofSubmitted || proofWarningAccepted) &&
    !isSubmitting &&
    !isPending;
  const buttonLabel = eligibility ? getButtonLabel(eligibility) : "Cancel Work";
  const displayedRequest = activeRequest ?? latestRequest;
  const shouldExecuteRequest =
    displayedRequest?.status === "approved_for_cancel" ||
    displayedRequest?.status === "cancel_failed";

  const handleCreateRequest = async () => {
    if (!walletIdentity.walletAddress) {
      const nextWarning = "Connect your wallet first.";
      setSubmitError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    const sanitizedReasonText = sanitizeMultilineInput(reasonText).slice(0, 4000);
    if (!sanitizedReasonText) {
      const nextWarning = "Say why you want to cancel.";
      setSubmitError(nextWarning);
      showWarningToast(nextWarning);
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const config = getRequiredEscrowActionConfig();
      const request = await createCancellationRequest({
        ...parent,
        requestedByWallet: walletIdentity.walletAddress,
        requestedByWalletType: walletIdentity.walletType ?? "external_wallet",
        clientWalletType: walletIdentity.walletType ?? "external_wallet",
        ...(milestone?.assignedFreelancerWallet || job.selectedFreelancerWallet
          ? { freelancerWalletType: "external_wallet" as const }
          : {}),
        reasonCategory,
        reasonText: sanitizedReasonText,
        clientWarningAccepted,
        proofWarningAccepted,
        escrowContractId: config.escrowContractId,
      });
      setIsOpen(false);
      setReasonText("");
      setClientWarningAccepted(false);
      setProofWarningAccepted(false);
      if (eligibility?.canCancelImmediately && eligibility.canExecuteOnChain && request) {
        await executeCancellation(request);
      }
    } catch (caught) {
      setSubmitError(
        caught instanceof Error ? caught.message : "The request couldn't be sent. Try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteActiveRequest = async () => {
    if (displayedRequest) {
      await executeCancellation(displayedRequest);
    }
  };

  if (!isClient && !displayedRequest) {
    return null;
  }

  const canFreelancerRespond =
    Boolean(displayedRequest) &&
    isSameWallet(walletIdentity.walletAddress, displayedRequest?.freelancerWallet ?? null) &&
    displayedRequest?.status === "pending_freelancer_response" &&
    displayedRequest?.freelancerResponseStatus === "pending";
  const canClientFinish =
    isClient && shouldExecuteRequest && displayedRequest?.onChainStatus !== "confirmed";
  const reasonLabel = displayedRequest
    ? (REASON_OPTIONS.find((option) => option.value === displayedRequest.reasonCategory)?.label ??
      "Other")
    : null;

  const resultNotices = (
    <>
      {error ? (
        <Notice tone="danger" title="Cancelling Didn't Finish">
          {error}
        </Notice>
      ) : null}
      {success ? (
        <Notice tone="success" title="Payment Hold Cancelled">
          <span>
            {success}{" "}
            {txExplorerUrl ? (
              <a
                className="inline-flex items-center gap-1 underline underline-offset-4"
                href={txExplorerUrl}
                target="_blank"
                rel="noreferrer"
              >
                View on Stellar
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </a>
            ) : null}
          </span>
        </Notice>
      ) : null}
    </>
  );

  return (
    <div className={`grid gap-2 ${className ?? ""}`}>
      {displayedRequest ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-body-sm text-ink-2">Cancellation</span>
            <CancellationStatusBadge status={displayedRequest.status} />
            <Button
              type="button"
              size="sm"
              variant={canFreelancerRespond || canClientFinish ? "primary" : "outline"}
              onClick={() => setIsRequestOpen(true)}
            >
              {canFreelancerRespond
                ? "Respond"
                : canClientFinish
                  ? "Finish Cancelling"
                  : "View Request"}
            </Button>
          </div>

          <Modal
            open={isRequestOpen}
            onOpenChange={(open) => {
              if (!isPending) setIsRequestOpen(open);
            }}
            dismissible={!isPending}
            size="lg"
            title="Cancellation Request"
            description={`Request ${displayedRequest.requestNumber}`}
          >
            <div className="grid gap-5">
              <DetailList
                items={[
                  {
                    label: "Status",
                    value: <CancellationStatusBadge status={displayedRequest.status} />,
                  },
                  { label: "Reason", value: reasonLabel },
                  {
                    label: "Details",
                    value: (
                      <span className="whitespace-pre-wrap">{displayedRequest.reasonText}</span>
                    ),
                  },
                ]}
              />

              <FreelancerCancellationResponsePanel request={displayedRequest} />

              {canClientFinish ? (
                <section className="grid gap-3 rounded-hr-md border border-line bg-surface p-4">
                  <div className="grid gap-1">
                    <h4 className="m-0 text-card-title text-ink">Finish Cancelling on Stellar</h4>
                    <p className="m-0 text-body-sm text-ink-2">
                      You'll approve once in your wallet to cancel the payment hold on Stellar.
                    </p>
                  </div>
                  <div>
                    <Button
                      type="button"
                      variant="destructive"
                      disabled={isPending}
                      onClick={() => void handleExecuteActiveRequest()}
                    >
                      {isPending ? (
                        <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : null}
                      {isPending
                        ? "Waiting for Your Wallet…"
                        : displayedRequest.status === "cancel_failed"
                          ? "Try Cancelling Again"
                          : "Cancel on Stellar"}
                    </Button>
                  </div>
                </section>
              ) : null}

              {resultNotices}

              <CancellationAgreementContext cancellationRequestId={displayedRequest._id} />
              <CancellationTimeline cancellationRequestId={displayedRequest._id} />
            </div>
          </Modal>
        </>
      ) : null}

      {!isRequestOpen ? resultNotices : null}

      {isClient && !displayedRequest ? (
        <>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              disabled={!eligibility || eligibility.blocked}
              title={eligibility?.blocked ? (eligibility.reason ?? undefined) : undefined}
              onClick={() => setIsOpen(true)}
            >
              {buttonLabel}
            </Button>
            {showEligibilityDisclosure && eligibility ? (
              <SafetyInfoDisclosure label="Why You Can or Can't Cancel">
                <CancellationEligibilityNotice eligibility={eligibility} />
              </SafetyInfoDisclosure>
            ) : null}
          </div>

          <Modal
            open={isOpen}
            onOpenChange={(open) => {
              if (!isSubmitting && !isPending) setIsOpen(open);
            }}
            size="md"
            title={buttonLabel}
            description={
              eligibility?.canCancelImmediately
                ? "Cancel the payment hold for this job. You'll approve it in your wallet."
                : eligibility?.requiresFreelancerResponse
                  ? "The freelancer has to accept before the job is cancelled."
                  : "Say why you want to cancel this job."
            }
            footer={
              <>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={isSubmitting}
                  onClick={() => setIsOpen(false)}
                >
                  Go Back
                </Button>
                <Button
                  type="button"
                  variant={eligibility?.canCancelImmediately ? "destructive" : "primary"}
                  disabled={!canSubmit}
                  onClick={() => void handleCreateRequest()}
                >
                  {isSubmitting ? (
                    <Loader2 className="mr-1 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  {isSubmitting ? "Sending…" : buttonLabel}
                </Button>
              </>
            }
          >
            <div className="grid gap-4">
              <CancellationEligibilityNotice eligibility={eligibility} />

              <Field label="Reason" id="cancellation-reason-category">
                <Select
                  value={reasonCategory}
                  onValueChange={(value) => setReasonCategory(value as TCancellationReasonCategory)}
                >
                  <SelectTrigger id="cancellation-reason-category" className="w-full">
                    <SelectValue placeholder="Choose a Reason" />
                  </SelectTrigger>
                  <SelectContent>
                    {REASON_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field label="Details" hint="The freelancer sees this.">
                <TextArea
                  value={reasonText}
                  onChange={(event) => setReasonText(event.target.value)}
                  placeholder="What happened, and why cancelling is the right step."
                  rows={4}
                  maxLength={4000}
                />
              </Field>

              <label
                htmlFor="cancellation-client-warning"
                className="flex cursor-pointer items-start gap-3 rounded-hr-md border border-line bg-surface p-3 text-body-sm text-ink"
              >
                <Checkbox
                  id="cancellation-client-warning"
                  checked={clientWarningAccepted}
                  onCheckedChange={(checked) => setClientWarningAccepted(checked === true)}
                  className="mt-0.5"
                />
                <span>
                  I understand the freelancer may need to agree, a reviewer may need to decide, or
                  my wallet may need to approve. I won't cancel to avoid reviewing work that was
                  sent.
                </span>
              </label>

              {eligibility?.proofSubmitted ? (
                <label
                  htmlFor="cancellation-proof-warning"
                  className="flex cursor-pointer items-start gap-3 rounded-hr-md border border-danger-line bg-danger-soft p-3 text-body-sm text-danger-text"
                >
                  <Checkbox
                    id="cancellation-proof-warning"
                    checked={proofWarningAccepted}
                    onCheckedChange={(checked) => setProofWarningAccepted(checked === true)}
                    className="mt-0.5"
                  />
                  <span>
                    I understand the freelancer already sent work, so I can only cancel if a review
                    or dispute outcome allows it.
                  </span>
                </label>
              ) : null}

              {submitError ? <Notice tone="danger">{submitError}</Notice> : null}
            </div>
          </Modal>
        </>
      ) : null}
    </div>
  );
}
