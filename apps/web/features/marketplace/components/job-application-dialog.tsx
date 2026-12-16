"use client";

/**
 * Apply from the Find Work list. The page owns which job is open and the
 * sending; this wraps the shared ProposalFlow with the job's facts and the
 * payment-hold note. If onboarding isn't finished it goes there first, as
 * before.
 */

import { TermHint } from "@/features/common/components/term-hint";
import { type TTrustSafetyNoticeType } from "@/features/marketplace/components/trust-safety-notice";
import { useOnboardingState } from "@/features/onboarding";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { JOB_PROPOSAL_NEXT, JobRecap } from "./apply-to-job-form";
import { ProposalFlow } from "./proposal-flow";

interface IJobApplicationDialogProps {
  readonly isOpen: boolean;
  readonly isSubmitting: boolean;
  readonly jobTitle: string;
  readonly budget: number;
  readonly asset: string;
  readonly deadlineAt?: number;
  readonly trustSafetyNoticeType: Extract<TTrustSafetyNoticeType, "unfunded" | "verified_funded">;
  readonly errorMessage: string | null;
  readonly onOpenChange: (isOpen: boolean) => void;
  /** Resolves `true` when the application was saved. */
  readonly onSubmit: (proposal: string, showcasedWorkEscrowId: string | null) => Promise<boolean>;
}

export function JobApplicationDialog({
  isOpen,
  isSubmitting,
  jobTitle,
  budget,
  asset,
  deadlineAt,
  trustSafetyNoticeType,
  errorMessage,
  onOpenChange,
  onSubmit,
}: IJobApplicationDialogProps) {
  const onboardingState = useOnboardingState();
  const router = useRouter();
  const [proposal, setProposal] = useState("");
  const [showcasedWorkEscrowId, setShowcasedWorkEscrowId] = useState<string | null>(null);

  const note =
    trustSafetyNoticeType === "verified_funded" ? (
      <>
        The client already put the money for this job in a{" "}
        <TermHint term="paymentHold">payment hold</TermHint>.
      </>
    ) : (
      <>
        The client hasn&apos;t put the money in a{" "}
        <TermHint term="paymentHold">payment hold</TermHint> yet. You can apply, but don&apos;t
        start work until they do.
      </>
    );

  return (
    <ProposalFlow
      open={isOpen}
      onOpenChange={onOpenChange}
      title={`Apply to "${jobTitle}"`}
      recap={<JobRecap budget={budget} asset={asset} deadlineAt={deadlineAt} />}
      note={note}
      proposal={proposal}
      onProposalChange={setProposal}
      showcasedWorkEscrowId={showcasedWorkEscrowId}
      onShowcasedWorkChange={setShowcasedWorkEscrowId}
      isSubmitting={isSubmitting}
      errorMessage={errorMessage}
      onBeforeReview={() => {
        if (
          onboardingState.isConnected &&
          !onboardingState.isLoading &&
          !onboardingState.isComplete
        ) {
          router.push("/onboarding");
          return false;
        }
        return true;
      }}
      onSend={async (cleaned, showcaseId) => {
        const saved = await onSubmit(cleaned, showcaseId);
        if (saved) {
          setProposal("");
          setShowcasedWorkEscrowId(null);
        }
        return saved;
      }}
      sentDescription={`The client can read your proposal for ${jobTitle} now.`}
      sentNext={JOB_PROPOSAL_NEXT}
    />
  );
}
