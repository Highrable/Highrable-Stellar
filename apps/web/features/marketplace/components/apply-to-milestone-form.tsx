"use client";

/**
 * Apply for one milestone (freelancer). The card shows one button or a status
 * line; the two-step window is the shared ProposalFlow. Closing the window
 * keeps what was typed until it's sent. Same `applyToMilestone` mutation.
 */

import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { TermHint } from "@/features/common/components/term-hint";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import { isSameWallet } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation } from "convex/react";
import { Check } from "lucide-react";
import { useState } from "react";

import type { TMilestoneApplicationGate } from "../types";
import type { TConvexDoc, TConvexId } from "@repo/convex-client";

import { JobRecap } from "./apply-to-job-form";
import { ProposalFlow } from "./proposal-flow";

export function ApplyToMilestoneForm({
  job,
  milestone,
  applicationGate,
  applications,
}: {
  job: TConvexDoc<"jobs">;
  milestone: TConvexDoc<"milestones">;
  applicationGate: TMilestoneApplicationGate;
  applications: TConvexDoc<"applications">[];
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const applyToMilestone = useMutation(api.applications.applyToMilestone);
  const [isOpen, setIsOpen] = useState(false);
  const [proposal, setProposal] = useState("");
  const [showcasedWorkEscrowId, setShowcasedWorkEscrowId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isClient = isSameWallet(walletIdentity.walletAddress, job.clientWallet);
  const hasApplied = applications.some((application) =>
    isSameWallet(application.freelancerWallet, walletIdentity.walletAddress),
  );
  const canApply = milestone.status === "open" && applicationGate.canApply;

  // The window stays mounted so "Proposal Sent" can show after the list updates.
  const statusLine = !canApply ? (
    <p className="m-0 text-body-sm text-ink-2">{applicationGate.message}</p>
  ) : !walletIdentity.isConnected ? (
    <div className="grid justify-items-start gap-2">
      <p className="m-0 text-body-sm text-ink-2">
        Connect your wallet to apply for this milestone.
      </p>
      <WalletConnectTrigger label="Connect Wallet to Apply" />
    </div>
  ) : isClient ? (
    <p className="m-0 text-body-sm text-ink-2">You posted this project.</p>
  ) : hasApplied ? (
    <p className="m-0 flex items-center gap-1.5 text-body-sm text-success-text">
      <Check className="size-4" aria-hidden="true" />
      You applied for this milestone. The client will review your proposal.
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
      await applyToMilestone({
        jobId: job._id as TConvexId<"jobs">,
        milestoneId: milestone._id as TConvexId<"milestones">,
        freelancerWallet: walletIdentity.walletAddress,
        ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
        ...(showcaseId ? { showcasedWorkEscrowId: showcaseId } : {}),
        proposal: cleaned,
      });
      setProposal("");
      setShowcasedWorkEscrowId(null);
      return true;
    } catch (caughtError) {
      setSubmitError(
        getReadableErrorMessage(
          caughtError,
          "Your proposal wasn't sent. Check your connection and try again.",
        ),
      );
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      {statusLine ?? (
        <Button type="button" onClick={() => setIsOpen(true)}>
          {proposal.trim() ? "Continue Your Proposal" : "Apply for This Milestone"}
        </Button>
      )}
      <ProposalFlow
        open={isOpen}
        onOpenChange={setIsOpen}
        title={`Apply for ${milestone.title}`}
        recap={
          <JobRecap
            budget={milestone.amount}
            asset={milestone.asset}
            deadlineAt={milestone.deadlineAt}
          />
        }
        note={
          <>
            You&apos;re applying for this milestone only, part of {job.title}. Don&apos;t start
            until the client puts its money in a{" "}
            <TermHint term="paymentHold">payment hold</TermHint>.
          </>
        }
        proposal={proposal}
        onProposalChange={setProposal}
        showcasedWorkEscrowId={showcasedWorkEscrowId}
        onShowcasedWorkChange={setShowcasedWorkEscrowId}
        isSubmitting={isSubmitting}
        errorMessage={submitError}
        onSend={send}
        sentDescription={`The client can read your proposal for ${milestone.title} now.`}
        sentNext={[
          "The client reviews the proposals for this milestone and picks someone.",
          "If it's you, wait until this milestone's payment is on hold before you start.",
        ]}
      />
    </div>
  );
}
