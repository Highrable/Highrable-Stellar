"use client";

/**
 * Apply to a Job from the job page (freelancer). The page shows one button
 * (or a status line); the two-step window is the shared ProposalFlow.
 * Closing the window keeps what was typed until it's sent. It runs the same
 * `applyToJob` mutation as before.
 */

import { formatAssetLabel } from "@/core/stellar/assets";
import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { TermHint } from "@/features/common/components/term-hint";
import { formatAmount } from "@/features/dashboard/lib/format";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import { isSameWallet } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation } from "convex/react";
import { Check } from "lucide-react";
import { useState } from "react";

import type { TConvexDoc, TConvexId } from "@repo/convex-client";

import { ProposalFlow } from "./proposal-flow";

/** Same next steps wherever a whole job is applied for. */
export const JOB_PROPOSAL_NEXT = [
  "The client reviews the proposals and picks someone.",
  "If it's you, you agree on the terms, then the client puts the payment on hold before you start.",
  "Your application shows under Applied Jobs on your dashboard.",
] as const;

export function toApplyErrorMessage(error: unknown): string {
  const readable = getReadableErrorMessage(
    error,
    "Your proposal wasn't sent. Check your connection and try again.",
  );
  return readable.toLowerCase().includes("already applied")
    ? "You already applied to this job."
    : readable;
}

export function JobRecap({
  budget,
  asset,
  deadlineAt,
}: {
  budget: number;
  asset: string;
  deadlineAt?: number;
}) {
  return (
    <DetailList
      items={[
        { label: "Budget", value: `${formatAmount(budget)} ${formatAssetLabel(asset)}` },
        {
          label: "Deadline",
          value: deadlineAt ? new Date(deadlineAt).toLocaleDateString() : "No deadline",
        },
      ]}
    />
  );
}

export function ApplyToJobForm({
  job,
  hasApplied,
  isCheckingApplicationStatus,
  onApplied,
}: {
  job: TConvexDoc<"jobs">;
  hasApplied: boolean;
  isCheckingApplicationStatus: boolean;
  onApplied: () => void;
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const applyToJob = useMutation(api.applications.applyToJob);
  const [isOpen, setIsOpen] = useState(false);
  const [proposal, setProposal] = useState("");
  const [showcasedWorkEscrowId, setShowcasedWorkEscrowId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isJobOpen =
    job.status === "open" || (job.status === "funded" && !job.selectedFreelancerWallet);
  const isClient = isSameWallet(walletIdentity.walletAddress, job.clientWallet);

  const statusLine = !walletIdentity.isConnected ? (
    <WalletConnectTrigger label="Connect Wallet to Apply" />
  ) : !isJobOpen ? (
    <p className="m-0 text-body-sm text-ink-2">This job isn&apos;t taking applications.</p>
  ) : isClient ? (
    <p className="m-0 text-body-sm text-ink-2">You posted this job.</p>
  ) : isCheckingApplicationStatus ? (
    <p className="m-0 text-body-sm text-ink-2">Checking your application…</p>
  ) : hasApplied ? (
    <p className="m-0 flex items-center gap-1.5 text-body-sm text-success-text">
      <Check className="size-4" aria-hidden="true" />
      You applied. The client will review your proposal.
    </p>
  ) : null;

  const send = async (cleaned: string, showcaseId: string | null) => {
    if (!walletIdentity.walletAddress) {
      setSubmitError("Connect your wallet to apply.");
      return false;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await applyToJob({
        jobId: job._id as TConvexId<"jobs">,
        freelancerWallet: walletIdentity.walletAddress,
        ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
        ...(showcaseId ? { showcasedWorkEscrowId: showcaseId } : {}),
        proposal: cleaned,
      });
      setProposal("");
      setShowcasedWorkEscrowId(null);
      onApplied();
      return true;
    } catch (caughtError) {
      setSubmitError(toApplyErrorMessage(caughtError));
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      {statusLine ?? (
        <Button type="button" onClick={() => setIsOpen(true)}>
          {proposal.trim() ? "Continue Your Proposal" : "Apply for This Job"}
        </Button>
      )}
      <ProposalFlow
        open={isOpen}
        onOpenChange={setIsOpen}
        title={`Apply to "${job.title}"`}
        recap={<JobRecap budget={job.budget} asset={job.asset} deadlineAt={job.deadlineAt} />}
        note={
          <>
            If you&apos;re hired, the client puts the money in a{" "}
            <TermHint term="paymentHold">payment hold</TermHint> before you start, so you know it is
            there.
          </>
        }
        proposal={proposal}
        onProposalChange={setProposal}
        showcasedWorkEscrowId={showcasedWorkEscrowId}
        onShowcasedWorkChange={setShowcasedWorkEscrowId}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onSend={send}
        sentDescription={`The client can read your proposal for ${job.title} now.`}
        sentNext={JOB_PROPOSAL_NEXT}
      />
    </div>
  );
}
