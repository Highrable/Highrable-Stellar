"use client";

import { getRequiredEscrowActionConfig } from "@/core/config/stellar-contracts";
import { submitWorkOnChain } from "@/core/stellar/escrow-contract";
import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { toBytesN32Hash } from "@/core/stellar/hashes";
import {
  isPendingStellarTransactionError,
  normalizeStellarError,
} from "@/core/stellar/transaction";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { AttachmentList, AttachmentUploader } from "@/features/attachments/components";
import { getReadableAttachmentError } from "@/features/attachments/lib";
import { showErrorToast, showSuccessToast, showWarningToast } from "@/features/common";
import { toFriendlyError } from "@/features/common/lib/friendly-error";
import { DeadlineBadge } from "@/features/deadlines";
import { isSameWallet } from "@/features/marketplace/lib/wallet";
import {
  buildNormalizedProofManifest,
  hashProofManifest,
  normalizeSubmissionNotes,
} from "@/features/work-submissions/lib/proof-hash";
import {
  DIRECT_STEPS,
  PREVIEW_STEPS,
  getCurrentWorkStep,
  getSubmissionStatus,
} from "@/features/work-submissions/lib/submission-status";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import { Steps } from "@repo/ui/components/highrable/core/steps";
import { TextArea, TextInput } from "@repo/ui/components/highrable/forms/text-input";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation, useQuery } from "convex/react";
import { ArrowUpRight, Loader2, Send } from "lucide-react";
import { useState } from "react";
import React from "react";

import type { TDraftAttachment } from "@/features/attachments/types";
import type { TConvexDoc, TConvexId } from "@repo/convex-client";

interface IWorkProofSubmissionPanelProps {
  readonly job: TConvexDoc<"jobs">;
  readonly escrow: TConvexDoc<"escrows"> | null | undefined;
  readonly milestone?: TConvexDoc<"milestones"> | null;
}

function formatDate(value?: number): string {
  return value ? new Date(value).toLocaleString() : "Pending";
}

function getReadyAttachmentIds(attachments: TDraftAttachment[]) {
  return attachments
    .filter((attachment) => attachment.status === "ready")
    .map((attachment) => attachment.id as TConvexId<"attachments">);
}

function formatRevisionPolicy(input?: {
  revisionPolicy: "none" | "fixed" | "unlimited";
  revisionLimit: number | null;
  revisionCount: number;
  remainingRevisions: number | null;
}): string {
  if (!input || input.revisionPolicy === "fixed") {
    const limit = input?.revisionLimit ?? 2;
    const count = input?.revisionCount ?? 0;
    return `${count} of ${limit} revisions used`;
  }
  if (input.revisionPolicy === "unlimited") {
    return "Unlimited Revisions";
  }

  return "No Revisions";
}

function WorkProofSubmissionDialogContent({
  job,
  escrow,
  milestone,
}: IWorkProofSubmissionPanelProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const { signTransaction } = useWallet();
  const [notes, setNotes] = useState("");
  const [draftAttachments, setDraftAttachments] = useState<TDraftAttachment[]>([]);
  const [revisionReason, setRevisionReason] = useState("");
  const [requestedChanges, setRequestedChanges] = useState("");
  const [revisionAttachments, setRevisionAttachments] = useState<TDraftAttachment[]>([]);
  const [requestingRevision, setRequestingRevision] = useState(false);
  const [acceptingPreview, setAcceptingPreview] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const viewerWallet = walletIdentity.walletAddress ?? undefined;
  const parentType = milestone ? "milestone" : "micro_gig";
  const parentId = milestone?._id ?? job._id;
  const submissions = useQuery(
    api.work_submissions.getSubmissionsByEscrow,
    escrow?.escrowId && viewerWallet ? { onChainEscrowId: escrow.escrowId, viewerWallet } : "skip",
  );
  const revisionPolicy = useQuery(
    api.revisions.getRevisionPolicyForParent,
    viewerWallet ? { parentType, parentId, viewerWallet } : "skip",
  );
  const activeRevision = useQuery(
    api.revisions.getActiveRevisionRequest,
    viewerWallet ? { parentType, parentId, viewerWallet } : "skip",
  );
  const revisionTimeline = useQuery(
    api.revisions.getRevisionTimeline,
    viewerWallet ? { parentType, parentId, viewerWallet } : "skip",
  );
  const agreementStatus = useQuery(api.work_agreements.getAgreementStatusForParent, {
    jobId: job._id,
  });
  const attachmentIds = getReadyAttachmentIds(draftAttachments);
  const revisionAttachmentIds = getReadyAttachmentIds(revisionAttachments);
  const attachmentDocs = useQuery(
    api.attachments.getManyByIds,
    attachmentIds.length > 0 && viewerWallet ? { attachmentIds, viewerWallet } : "skip",
  );

  const createDraft = useMutation(api.work_submissions.createWorkSubmissionDraft);
  const submitMetadata = useMutation(api.work_submissions.submitWorkProofMetadata);
  const requestRevision = useMutation(api.revisions.requestRevision);
  const acceptPreview = useMutation(api.work_submissions.acceptPreviewSubmission);
  const markAnchoring = useMutation(api.work_submissions.markSubmissionAnchoring);
  const markAnchored = useMutation(api.work_submissions.markSubmissionAnchored);
  const markFailed = useMutation(api.work_submissions.markSubmissionAnchorFailed);
  const retryAnchor = useMutation(api.work_submissions.retrySubmissionAnchor);
  const updateEscrowStatus = useMutation(api.escrows.updateEscrowStatus);
  const createTransaction = useMutation(api.transactions.createTransaction);
  const updateTransactionStatus = useMutation(api.transactions.updateTransactionStatus);

  const setWarning = (message: string) => {
    setError(message);
    showWarningToast(message);
  };

  const latestSubmission = submissions?.[0] ?? null;
  const latestSubmittedSubmission =
    submissions?.find(
      (submission) => submission.status !== "draft" && submission.status !== "cancelled",
    ) ?? null;
  const latestReviewSubmission =
    submissions?.find((submission) => submission.status === "submitted_for_review") ?? null;
  const acceptedSubmission =
    submissions?.find(
      (submission) =>
        submission.status === "accepted_for_final" ||
        submission.status === "anchoring" ||
        submission.status === "anchored" ||
        submission.status === "anchor_failed",
    ) ?? null;
  const isPreviewEnabled =
    revisionPolicy?.revisionPolicy === "fixed" || revisionPolicy?.revisionPolicy === "unlimited";
  const isRevisionPolicyLoading = viewerWallet !== undefined && revisionPolicy === undefined;
  const agreementAccepted =
    agreementStatus?.status === "accepted" || agreementStatus?.status === "locked";
  const canViewProof =
    walletIdentity.isConnected &&
    (isSameWallet(walletIdentity.walletAddress, escrow?.clientWallet ?? null) ||
      isSameWallet(walletIdentity.walletAddress, escrow?.freelancerWallet ?? null));
  const canSubmitOriginal =
    Boolean(escrow?.escrowId) &&
    escrow?.status === "funded" &&
    agreementAccepted &&
    !isRevisionPolicyLoading &&
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.freelancerWallet ?? null);
  const canSubmitRevision =
    Boolean(escrow?.escrowId) &&
    (escrow?.status === "funded" || escrow?.status === "submitted") &&
    agreementAccepted &&
    Boolean(activeRevision) &&
    !isRevisionPolicyLoading &&
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.freelancerWallet ?? null);
  const canSubmit = canSubmitOriginal || canSubmitRevision;
  const canRequestRevision =
    Boolean(latestSubmittedSubmission) &&
    Boolean(walletIdentity.walletType) &&
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.clientWallet ?? job.clientWallet) &&
    !activeRevision &&
    (escrow?.status === "funded" || escrow?.status === "submitted") &&
    latestReviewSubmission !== null &&
    revisionPolicy?.revisionPolicy !== "none" &&
    (revisionPolicy?.remainingRevisions === null || (revisionPolicy?.remainingRevisions ?? 0) > 0);
  const canAcceptPreview =
    latestReviewSubmission !== null &&
    !activeRevision &&
    isPreviewEnabled &&
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.clientWallet ?? job.clientWallet);
  const canAnchorAcceptedPreview =
    acceptedSubmission !== null &&
    (acceptedSubmission.status === "accepted_for_final" ||
      acceptedSubmission.status === "anchor_failed") &&
    escrow?.status === "funded" &&
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.freelancerWallet ?? null);
  const hasUploadingAttachment = draftAttachments.some(
    (attachment) => attachment.status === "uploading",
  );
  const hasProofBody = normalizeSubmissionNotes(notes).length > 0 || attachmentIds.length > 0;
  const isImmutable = Boolean(
    latestSubmission &&
    latestSubmission.status !== "draft" &&
    latestSubmission.status !== "cancelled",
  );

  const anchorSubmission = async (submission: TConvexDoc<"workSubmissions">) => {
    if (!escrow?.escrowId || !walletIdentity.walletAddress || !walletIdentity.walletType) {
      throw new Error("Connect your wallet to continue.");
    }
    if (!submission.proofHash) {
      throw new Error("This work record is missing its receipt ID. Refresh the page.");
    }

    const config = getRequiredEscrowActionConfig();
    const clientRequestId = `submit_work:${submission._id}:${Date.now()}`;

    await retryAnchor({
      submissionId: submission._id,
      walletAddress: walletIdentity.walletAddress,
    });
    await markAnchoring({
      submissionId: submission._id,
      walletAddress: walletIdentity.walletAddress,
    });
    await createTransaction({
      walletAddress: walletIdentity.walletAddress,
      walletType: walletIdentity.walletType,
      type: "submit_work",
      clientRequestId,
      escrowId: escrow.escrowId,
      onChainEscrowId: escrow.escrowId,
      jobId: job._id,
      ...(milestone ? { milestoneId: milestone._id } : {}),
      proofHash: submission.proofHash,
      status: "pending",
    });

    try {
      const result = await submitWorkOnChain({
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        escrowContractId: config.escrowContractId,
        sourceAddress: walletIdentity.walletAddress,
        signTransaction,
        walletType: walletIdentity.walletType,
        operationId: clientRequestId,
        freelancer: escrow.freelancerWallet!,
        escrowId: escrow.escrowId,
        proofHash: await toBytesN32Hash(submission.proofHash),
      });

      await updateEscrowStatus({
        escrowId: escrow.escrowId,
        status: "submitted",
        txHash: result.txHash,
        txType: "submit_work",
      });
      await updateTransactionStatus({
        clientRequestId,
        txHash: result.txHash,
        status: "success",
        confirmedAt: Date.now(),
      });
      await markAnchored({
        submissionId: submission._id,
        walletAddress: walletIdentity.walletAddress,
        transactionHash: result.txHash,
        stellarExpertUrl: getTxExplorerUrl(result.txHash),
      });
    } catch (error) {
      const message = normalizeStellarError(error);
      await updateTransactionStatus({
        clientRequestId,
        status: isPendingStellarTransactionError(error) ? "pending" : "failed",
        errorMessage: message,
      });
      if (!isPendingStellarTransactionError(error)) {
        await markFailed({
          submissionId: submission._id,
          walletAddress: walletIdentity.walletAddress,
          errorMessage: message,
        });
      }
      throw new Error(
        isPendingStellarTransactionError(error)
          ? "Stellar hasn't confirmed the recording yet. Check its status before trying again."
          : "Your work was saved, but recording it on Stellar didn't finish. Try recording again.",
      );
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (!escrow?.escrowId || !escrow.freelancerWallet) {
      setWarning("This job isn't ready for work to be sent yet.");
      return;
    }
    if (!walletIdentity.walletAddress || !walletIdentity.walletType) {
      setWarning("Connect your wallet to send work.");
      return;
    }
    if (!canSubmit) {
      setWarning(
        isRevisionPolicyLoading
          ? "Still loading the revision rules. Try again in a moment."
          : "Only the hired freelancer can send work for this job.",
      );
      return;
    }
    if (!hasProofBody) {
      setWarning("Add a note or at least one file before sending.");
      return;
    }
    if (hasUploadingAttachment || attachmentDocs === undefined) {
      setWarning("Wait for your files to finish uploading.");
      return;
    }

    setPending(true);
    try {
      const submittedAt = Date.now();
      const config = getRequiredEscrowActionConfig();
      const draftId = await createDraft({
        onChainEscrowId: escrow.escrowId,
        submittedByWallet: walletIdentity.walletAddress,
        submittedByWalletType: walletIdentity.walletType,
        ...(activeRevision ? { revisionRequestId: activeRevision._id } : {}),
      });
      const manifest = await buildNormalizedProofManifest({
        network: config.networkPassphrase,
        escrowContractId: config.escrowContractId,
        onChainEscrowId: escrow.escrowId,
        convexEscrowId: escrow._id,
        parentType: milestone ? "milestone" : "micro_gig",
        parentId: milestone?._id ?? job._id,
        jobId: job._id,
        milestoneId: milestone?._id ?? null,
        clientWallet: escrow.clientWallet,
        freelancerWallet: escrow.freelancerWallet,
        submittedByWallet: walletIdentity.walletAddress,
        submittedByWalletType: walletIdentity.walletType,
        submittedAt,
        notes,
        attachments: attachmentDocs ?? [],
        ...(activeRevision
          ? {
              revisionContext: {
                revisionRequestId: activeRevision._id,
                revisionNumber: activeRevision.revisionNumber,
                previousSubmissionId: activeRevision.workSubmissionId,
              },
            }
          : {}),
      });
      const proofHash = await hashProofManifest(manifest);
      const submission = await submitMetadata({
        submissionId: draftId,
        submittedByWallet: walletIdentity.walletAddress,
        notes,
        attachmentIds,
        normalizedManifest: manifest,
        proofHash,
        submittedAt,
      });

      if (activeRevision || isPreviewEnabled) {
        setNotes("");
        setDraftAttachments([]);
        showSuccessToast(activeRevision ? "Revised preview sent." : "Preview sent.");
        return;
      }

      await anchorSubmission(submission);
      setNotes("");
      setDraftAttachments([]);
      showSuccessToast("Work delivered and recorded on Stellar.");
    } catch (error) {
      const nextError = getReadableAttachmentError(error, "Your work wasn't sent. Try again.");
      setError(nextError);
      showErrorToast(nextError);
    } finally {
      setPending(false);
    }
  };

  const handleAcceptPreview = async () => {
    setError(null);
    if (!latestReviewSubmission || !walletIdentity.walletAddress) {
      setWarning("There's no preview to accept yet.");
      return;
    }

    setAcceptingPreview(true);
    try {
      await acceptPreview({
        submissionId: latestReviewSubmission._id,
        clientWallet: walletIdentity.walletAddress,
      });
      showSuccessToast("Accepted as final. The freelancer records it next.");
    } catch (error) {
      const nextError = getReadableAttachmentError(
        error,
        "Couldn't accept the preview. Try again.",
      );
      setError(nextError);
      showErrorToast(nextError);
    } finally {
      setAcceptingPreview(false);
    }
  };

  const handleRequestRevision = async () => {
    setError(null);
    if (!latestReviewSubmission || !walletIdentity.walletAddress || !walletIdentity.walletType) {
      setWarning("You can ask for changes once the freelancer sends a preview.");
      return;
    }
    if (!requestedChanges.trim()) {
      setWarning("Say what should change before sending.");
      return;
    }
    if (revisionAttachments.some((attachment) => attachment.status === "uploading")) {
      setWarning("Wait for your files to finish uploading.");
      return;
    }

    setRequestingRevision(true);
    try {
      await requestRevision({
        parentType,
        parentId,
        workSubmissionId: latestReviewSubmission._id,
        clientWallet: walletIdentity.walletAddress,
        requestedByWalletType: walletIdentity.walletType,
        reason: revisionReason || "Changes requested",
        requestedChanges,
        attachmentIds: revisionAttachmentIds,
      });
      setRevisionReason("");
      setRequestedChanges("");
      setRevisionAttachments([]);
      showSuccessToast("Change request sent.");
    } catch (error) {
      const nextError = getReadableAttachmentError(
        error,
        "Your change request wasn't sent. Try again.",
      );
      setError(nextError);
      showErrorToast(nextError);
    } finally {
      setRequestingRevision(false);
    }
  };

  const handleRetry = async (submission: TConvexDoc<"workSubmissions">) => {
    setPending(true);
    setError(null);
    try {
      await anchorSubmission(submission);
      showSuccessToast("Work recorded on Stellar.");
    } catch (error) {
      const nextError = getReadableAttachmentError(error, "Recording didn't finish. Try again.");
      setError(nextError);
      showErrorToast(nextError);
    } finally {
      setPending(false);
    }
  };

  const submitButtonLabel = canSubmitRevision
    ? "Send Revised Preview"
    : isPreviewEnabled
      ? "Send Preview"
      : "Send Final Work";
  const isFreelancer =
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.freelancerWallet ?? null);
  const remaining = revisionPolicy?.remainingRevisions;
  const revisionsLeftText =
    revisionPolicy?.revisionPolicy === "none"
      ? "No changes can be requested on this job."
      : revisionPolicy?.revisionPolicy === "unlimited" || remaining === null
        ? "The client can ask for changes as often as needed."
        : `The client can ask for changes ${remaining ?? 0} more time${remaining === 1 ? "" : "s"}.`;
  const steps = isPreviewEnabled ? PREVIEW_STEPS : DIRECT_STEPS;
  const currentStep = getCurrentWorkStep({
    previewEnabled: isPreviewEnabled,
    latestStatus: latestSubmittedSubmission?.status ?? null,
    escrowStatus: escrow?.status,
  });
  const visibleStep = steps.some((step) => step.id === currentStep) ? currentStep : steps[0].id;
  const friendlyError = error ? toFriendlyError(new Error(error), "Something didn't work.") : null;

  return (
    <div className="grid gap-6">
      {!isRevisionPolicyLoading ? <Steps steps={steps} current={visibleStep} /> : null}

      <DetailList
        items={[
          { label: "Work", value: milestone ? milestone.title : job.title },
          { label: "Revisions", value: formatRevisionPolicy(revisionPolicy ?? undefined) },
          { label: "Versions Sent", value: String(submissions?.length ?? 0) },
        ]}
      />

      {!agreementAccepted ? (
        <Notice tone="warning" title="Agreement Needed First">
          {agreementStatus?.status === "pending_acceptance"
            ? "The freelancer needs to accept the agreement before work can be sent."
            : agreementStatus?.status === "rejected"
              ? "The agreement was turned down. The client needs to send a new one before work can continue."
              : "Both sides need to accept the agreement before work can be sent."}
        </Notice>
      ) : null}

      {friendlyError ? (
        <Notice
          tone={friendlyError.moneyMoved === "unknown" ? "warning" : "danger"}
          title={friendlyError.title}
        >
          {friendlyError.description}
          {friendlyError.fix ? ` ${friendlyError.fix}` : ""}
        </Notice>
      ) : null}

      {canSubmit && (!isImmutable || canSubmitRevision) ? (
        <section className="grid gap-4" aria-label="Send your work">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="m-0 text-card-title text-ink">
              {canSubmitRevision ? "Send the Revised Version" : "Send Your Work"}
            </h3>
            <DeadlineBadge
              deadlineAt={milestone?.deadlineAt ?? job.deadlineAt}
              submittedAt={milestone?.submittedAt ?? job.submittedAt}
              completedAt={milestone?.completedAt ?? job.completedAt}
              approvedAt={milestone?.approvedAt ?? job.approvedAt}
              escrowStatus={escrow?.status}
              workStatus={milestone?.status ?? job.status}
            />
          </div>
          <p className="m-0 text-body-sm text-ink-2">
            {isPreviewEnabled
              ? `The client sees a preview first and can accept it or ask for changes. ${revisionsLeftText}`
              : "This sends your final work and records it on Stellar, so you'll approve once in your wallet. The client then releases the payment."}
          </p>
          {activeRevision ? (
            <Notice tone="info" title="What the Client Asked For">
              <span className="whitespace-pre-line">{activeRevision.requestedChanges}</span>
            </Notice>
          ) : null}
          <Field
            label={canSubmitRevision ? "What Changed" : "Notes for the Client"}
            hint="Links, how to use it, anything they should check."
          >
            <TextArea
              value={notes}
              disabled={pending}
              rows={5}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={
                canSubmitRevision
                  ? "What you changed since the last version."
                  : "What you did, links to the work, and how to check it."
              }
            />
          </Field>
          <div className="rounded-hr-md border border-line bg-surface-sunken p-4">
            <AttachmentUploader
              value={draftAttachments}
              onChange={setDraftAttachments}
              disabled={pending}
              ownerRole="freelancer"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              disabled={
                pending || isRevisionPolicyLoading || hasUploadingAttachment || !hasProofBody
              }
              onClick={() => void handleSubmit()}
            >
              {pending ? (
                <Loader2
                  className="size-4 animate-spin motion-reduce:animate-none"
                  aria-hidden="true"
                />
              ) : null}
              {pending
                ? isPreviewEnabled || canSubmitRevision
                  ? "Sending…"
                  : "Waiting for Your Wallet…"
                : submitButtonLabel}
            </Button>
            <span className="text-caption text-ink-3">
              {hasUploadingAttachment
                ? "Uploading files…"
                : `${attachmentIds.length} file${attachmentIds.length === 1 ? "" : "s"} ready`}
            </span>
          </div>
        </section>
      ) : null}

      {canAcceptPreview ? (
        <section className="grid gap-3 rounded-hr-lg border border-line bg-surface p-5">
          <h3 className="m-0 text-card-title text-ink">The Freelancer Sent Their Work</h3>
          <p className="m-0 text-body-sm text-ink-2">
            Check the notes and files below. Accept it as final, or ask for changes.{" "}
            {revisionsLeftText}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={acceptingPreview}
              onClick={() => void handleAcceptPreview()}
            >
              {acceptingPreview ? "Accepting…" : "Accept as Final"}
            </Button>
          </div>
        </section>
      ) : null}

      {canAnchorAcceptedPreview && acceptedSubmission ? (
        <section className="grid gap-3 rounded-hr-lg border border-success-line bg-success-soft p-5">
          <h3 className="m-0 text-card-title text-ink">The Client Accepted Your Work</h3>
          <p className="m-0 text-body-sm text-ink-2">
            Record the final version on Stellar so the client can release your payment. You&apos;ll
            approve once in your wallet.
          </p>
          <div>
            <Button
              type="button"
              disabled={pending}
              onClick={() => void handleRetry(acceptedSubmission)}
            >
              {pending ? "Waiting for Your Wallet…" : "Record Final Work"}
            </Button>
          </div>
        </section>
      ) : null}

      {canRequestRevision ? (
        <section
          className="grid gap-4 rounded-hr-lg border border-line p-5"
          aria-label="Ask for Changes"
        >
          <div className="grid gap-1">
            <h3 className="m-0 text-card-title text-ink">Ask for Changes</h3>
            <p className="m-0 text-body-sm text-ink-2">
              Say clearly what should change so the freelancer can fix it. {revisionsLeftText}
            </p>
          </div>
          <Field label="Short Reason" optional>
            <TextInput
              value={revisionReason}
              disabled={requestingRevision}
              onChange={(event) => setRevisionReason(event.target.value)}
              placeholder="For example: colours don't match the brand"
            />
          </Field>
          <Field label="What Should Change">
            <TextArea
              value={requestedChanges}
              disabled={requestingRevision}
              rows={4}
              onChange={(event) => setRequestedChanges(event.target.value)}
              placeholder="List each change you need."
            />
          </Field>
          <div className="rounded-hr-md border border-line bg-surface-sunken p-4">
            <AttachmentUploader
              value={revisionAttachments}
              onChange={setRevisionAttachments}
              disabled={requestingRevision}
              ownerRole="client"
            />
          </div>
          <div>
            <Button
              type="button"
              variant="outline"
              disabled={requestingRevision || !requestedChanges.trim()}
              onClick={() => void handleRequestRevision()}
            >
              {requestingRevision ? "Sending…" : "Send Change Request"}
            </Button>
          </div>
        </section>
      ) : null}

      <section className="grid gap-4 border-t border-line pt-6" aria-label="Work sent">
        <h3 className="m-0 text-card-title text-ink">Work Sent</h3>

        {canViewProof && submissions === undefined ? (
          <SkeletonGroup label="Loading work">
            <Skeleton variant="media" height={120} />
          </SkeletonGroup>
        ) : latestSubmission ? (
          <div className="grid gap-6">
            <article className="grid gap-4 rounded-hr-lg border border-line bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <StatusBadge tone={getSubmissionStatus(latestSubmission.status).tone}>
                    {getSubmissionStatus(latestSubmission.status).label}
                  </StatusBadge>
                  <span className="text-caption text-ink-3">
                    Sent {formatDate(latestSubmission.submittedAt)}
                  </span>
                </div>
                {latestSubmission.status === "anchor_failed" &&
                (canSubmit || canAnchorAcceptedPreview) ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={pending}
                    onClick={() => void handleRetry(latestSubmission)}
                  >
                    Try Recording Again
                  </Button>
                ) : null}
              </div>

              {latestSubmission.notes ? (
                <p className="m-0 text-body-sm whitespace-pre-wrap text-ink">
                  {latestSubmission.notes}
                </p>
              ) : null}

              <div className="rounded-hr-md border border-line bg-surface-sunken p-4">
                <AttachmentList attachments={latestSubmission.attachments ?? []} readOnly />
              </div>

              <DetailList
                items={[
                  {
                    label: "Deadline",
                    value: latestSubmission.deadlineStatus
                      ? latestSubmission.deadlineStatus.replace(/_/g, " ")
                      : "Not set",
                  },
                  {
                    label: "On Stellar",
                    value: latestSubmission.stellarExpertUrl ? (
                      <a
                        href={latestSubmission.stellarExpertUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-accent-text hover:underline"
                      >
                        View Record
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      </a>
                    ) : isPreviewEnabled && latestSubmission.status !== "anchor_failed" ? (
                      "Recorded after the client accepts it"
                    ) : (
                      "Not recorded yet"
                    ),
                  },
                ]}
              />

              {latestSubmission.anchorErrorMessage ? (
                <Notice tone="danger" title="Recording Didn't Finish">
                  {latestSubmission.anchorErrorMessage}
                </Notice>
              ) : null}
            </article>

            {revisionTimeline && revisionTimeline.length > 0 ? (
              <div className="grid gap-3">
                <h4 className="m-0 text-label text-ink">History</h4>
                <ol className="m-0 grid list-none divide-y divide-line border-y border-line p-0">
                  {revisionTimeline.map((event) => (
                    <li
                      key={`${event.kind}-${event.at}-${event.submission?._id ?? event.revision?._id ?? "event"}`}
                      className="grid gap-2 py-4"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={event.kind === "submission" ? "info" : "warning"}>
                          {event.kind === "submission"
                            ? event.submission?.revisionRequestId
                              ? "Revised Version"
                              : "First Version"
                            : `Change Request ${event.revision?.revisionNumber ?? ""}`.trim()}
                        </StatusBadge>
                        <span className="text-caption text-ink-3">{formatDate(event.at)}</span>
                      </div>
                      {event.kind !== "submission" && event.revision?.requestedChanges ? (
                        <p className="m-0 text-body-sm whitespace-pre-line text-ink-2">
                          {event.revision.requestedChanges}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
          </div>
        ) : (
          <EmptyState
            icon={Send}
            title="No Work Sent Yet"
            description={
              isFreelancer
                ? "When you're ready, send your notes and files above."
                : "You'll see the freelancer's work here when they send it."
            }
          />
        )}
      </section>
    </div>
  );
}

function getWorkSubmissionButtonLabel(input: {
  readonly escrowStatus?: string;
  readonly jobStatus?: string;
  readonly isSelectedFreelancer: boolean;
  readonly isClient: boolean;
}): string {
  if (input.escrowStatus === "released" || input.jobStatus === "completed") {
    return "View Final Work";
  }

  if (input.escrowStatus === "submitted") {
    return input.isClient ? "Review Work" : "View Your Work";
  }

  if (input.escrowStatus === "funded" && input.isSelectedFreelancer) {
    return "Send Work";
  }

  return input.isClient ? "View Work" : "Open Work";
}

function getWorkSubmissionSummary(input: {
  readonly latestSubmission: TConvexDoc<"workSubmissions"> | null | undefined;
  readonly escrowStatus?: string;
  readonly jobStatus?: string;
  readonly canSubmit: boolean;
  readonly isClient: boolean;
}): string {
  if (input.latestSubmission === undefined) {
    return "Checking for sent work…";
  }

  if (input.latestSubmission) {
    if (input.escrowStatus === "released" || input.jobStatus === "completed") {
      return "Payment released. The final work is here.";
    }
    if (input.latestSubmission.status === "submitted_for_review" && input.isClient) {
      return "The freelancer sent their work. Review it and accept it or ask for changes.";
    }
    if (input.latestSubmission.status === "accepted_for_final" && !input.isClient) {
      return "The client accepted your work. Record it on Stellar to get paid.";
    }
    return getSubmissionStatus(input.latestSubmission.status).label + ".";
  }

  if (input.canSubmit) {
    return "Send your notes, links or files when the work is ready.";
  }

  return input.isClient ? "The freelancer hasn't sent any work yet." : "No work sent yet.";
}

export function WorkProofSubmissionPanel({
  job,
  escrow,
  milestone,
}: IWorkProofSubmissionPanelProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const [isOpen, setIsOpen] = useState(false);
  const viewerWallet = walletIdentity.walletAddress ?? undefined;
  const latestSubmission = useQuery(
    api.work_submissions.getLatestSubmissionForEscrow,
    escrow?.escrowId && viewerWallet ? { onChainEscrowId: escrow.escrowId, viewerWallet } : "skip",
  );
  const agreementStatus = useQuery(api.work_agreements.getAgreementStatusForParent, {
    jobId: job._id,
  });

  const isSelectedFreelancer =
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.freelancerWallet ?? null);
  const isClient =
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, escrow?.clientWallet ?? job.clientWallet);
  const agreementAccepted =
    agreementStatus?.status === "accepted" || agreementStatus?.status === "locked";
  const canSubmit =
    Boolean(escrow?.escrowId) &&
    escrow?.status === "funded" &&
    agreementAccepted &&
    isSelectedFreelancer;
  const buttonLabel = getWorkSubmissionButtonLabel({
    escrowStatus: escrow?.status,
    jobStatus: job.status,
    isSelectedFreelancer,
    isClient,
  });
  const summary = getWorkSubmissionSummary({
    latestSubmission,
    escrowStatus: escrow?.status,
    jobStatus: job.status,
    canSubmit,
    isClient,
  });
  const isReleased = escrow?.status === "released" || job.status === "completed";
  // The action someone is waiting on gets the main button; otherwise it's secondary.
  const needsAction =
    canSubmit ||
    (isClient && latestSubmission?.status === "submitted_for_review") ||
    (isSelectedFreelancer &&
      (latestSubmission?.status === "accepted_for_final" ||
        latestSubmission?.status === "anchor_failed"));
  const status = latestSubmission ? getSubmissionStatus(latestSubmission.status) : null;

  return (
    <section
      className="rounded-hr-lg border border-line bg-surface p-4"
      aria-label={isReleased ? "Final work" : "Work"}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid min-w-0 gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-card-title text-ink">{isReleased ? "Final Work" : "Work"}</h2>
            {status ? <StatusBadge tone={status.tone}>{status.label}</StatusBadge> : null}
          </div>
          <p className="m-0 text-body-sm text-ink-2">{summary}</p>
        </div>

        <Button
          type="button"
          variant={needsAction ? "primary" : "outline"}
          disabled={!escrow?.escrowId || !walletIdentity.isConnected}
          className="shrink-0 self-start sm:self-center"
          onClick={() => setIsOpen(true)}
        >
          {buttonLabel}
        </Button>

        <Modal
          open={isOpen}
          onOpenChange={setIsOpen}
          size="lg"
          title={isReleased ? "Final Work" : milestone ? `Work for ${milestone.title}` : "Work"}
          description={
            isReleased
              ? "The work that was delivered and paid for."
              : "Send work, review it, and see everything that was sent."
          }
        >
          <WorkProofSubmissionDialogContent job={job} escrow={escrow} milestone={milestone} />
        </Modal>
      </div>
    </section>
  );
}
