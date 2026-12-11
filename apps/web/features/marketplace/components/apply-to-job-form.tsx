"use client";

/**
 * Apply to a Job (freelancer). Two steps in one window:
 * 1. Write Your Proposal: a short recap of the job, the proposal (10 to 1,000
 *    characters, same rules as before) and optional past work.
 * 2. Review & Send: what the client will see, then Send Proposal.
 * Then "Proposal Sent" and what happens next.
 *
 * Closing the window or going back keeps what was typed until it's sent.
 * It runs the same `applyToJob` mutation as before.
 */

import { formatAssetLabel } from "@/core/stellar/assets";
import { WalletConnectTrigger } from "@/core/wallet/components/wallet-connect-trigger";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { sanitizeMultilineInput } from "@/features/common";
import { TermHint } from "@/features/common/components/term-hint";
import { formatAmount } from "@/features/dashboard/lib/format";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import { isSameWallet, shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Outcome } from "@repo/ui/components/highrable/core/outcome";
import { Steps } from "@repo/ui/components/highrable/core/steps";
import { TextArea } from "@repo/ui/components/highrable/forms/text-input";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { Avatar } from "@repo/ui/components/highrable/social/avatar";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation, useQuery } from "convex/react";
import { Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { z } from "zod";

import type { TConvexDoc, TConvexId } from "@repo/convex-client";

import { ShowcaseWorkSelector } from "./showcase-work-selector";

const PROPOSAL_MIN = 10;
const PROPOSAL_MAX = 1000;

const APPLY_PROPOSAL_SCHEMA = z
  .string()
  .transform(sanitizeMultilineInput)
  .pipe(z.string().min(PROPOSAL_MIN, "Write at least 10 characters about how you'd do the job."))
  .pipe(z.string().max(PROPOSAL_MAX, "Keep your proposal under 1,000 characters."));

const STEPS = [
  { id: "write", title: "Write Your Proposal" },
  { id: "review", title: "Review & Send" },
] as const;

type TStep = (typeof STEPS)[number]["id"] | "sent";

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
  const me = useQuery(
    api.users.queries.getUserByWallet,
    walletIdentity.walletAddress ? { walletAddress: walletIdentity.walletAddress } : "skip",
  );
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<TStep>("write");
  const [proposal, setProposal] = useState("");
  const [showcasedWorkEscrowId, setShowcasedWorkEscrowId] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isJobOpen =
    job.status === "open" || (job.status === "funded" && !job.selectedFreelancerWallet);
  const isClient = isSameWallet(walletIdentity.walletAddress, job.clientWallet);

  // The window stays mounted for the "Proposal Sent" screen even after the page shows "applied".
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

  const myName = me?.name?.trim() || shortenWalletAddress(walletIdentity.walletAddress);
  const mySkills = (me?.coreSkills?.length ? me.coreSkills : (me?.skills ?? [])).slice(0, 3);
  const amountLabel = `${formatAmount(job.budget)} ${formatAssetLabel(job.asset)}`;
  const trimmedLength = proposal.trim().length;

  const goToReview = () => {
    const parsed = APPLY_PROPOSAL_SCHEMA.safeParse(proposal);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Check your proposal.");
      return;
    }
    setFieldError(null);
    setStep("review");
  };

  const send = async () => {
    if (!walletIdentity.walletAddress) {
      setSubmitError("Connect your wallet to apply.");
      return;
    }
    const parsed = APPLY_PROPOSAL_SCHEMA.safeParse(proposal);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Check your proposal.");
      setStep("write");
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await applyToJob({
        jobId: job._id as TConvexId<"jobs">,
        freelancerWallet: walletIdentity.walletAddress,
        ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
        ...(showcasedWorkEscrowId ? { showcasedWorkEscrowId } : {}),
        proposal: parsed.data,
      });
      setProposal("");
      setShowcasedWorkEscrowId(null);
      setStep("sent");
      onApplied();
    } catch (caughtError) {
      const readable = getReadableErrorMessage(
        caughtError,
        "Your proposal wasn't sent. Check your connection and try again.",
      );
      setSubmitError(
        readable.toLowerCase().includes("already applied")
          ? "You already applied to this job."
          : readable,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open && isSubmitting) return;
    setIsOpen(open);
    // Text is kept when closing; only a sent proposal starts over.
    if (!open && step === "sent") setStep("write");
  };

  const dialog =
    step === "sent" ? (
      <Modal
        open={isOpen}
        onOpenChange={handleOpenChange}
        size="md"
        title="Proposal Sent"
        hideHeader
        footer={
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
            <Button onClick={() => handleOpenChange(false)}>Back to Job</Button>
          </>
        }
      >
        <Outcome
          title="Proposal Sent"
          description={`The client can read your proposal for ${job.title} now.`}
          next={[
            "The client reviews the proposals and picks someone.",
            "If it's you, you agree on the terms, then the client puts the payment on hold before you start.",
            "Your application shows under Applied Jobs on your dashboard.",
          ]}
        />
      </Modal>
    ) : (
      <Modal
        open={isOpen}
        onOpenChange={handleOpenChange}
        size="lg"
        title={`Apply to ${job.title}`}
        dismissible={!isSubmitting}
        footer={
          step === "write" ? (
            <>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Close
              </Button>
              <Button onClick={goToReview}>Review Proposal</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => setStep("write")} disabled={isSubmitting}>
                Back
              </Button>
              <Button onClick={() => void send()} disabled={isSubmitting}>
                {isSubmitting ? "Sending…" : "Send Proposal"}
              </Button>
            </>
          )
        }
      >
        <Steps steps={STEPS} current={step} />

        {step === "write" ? (
          <>
            <DetailList
              items={[
                { label: "Budget", value: amountLabel },
                {
                  label: "Deadline",
                  value: job.deadlineAt
                    ? new Date(job.deadlineAt).toLocaleDateString()
                    : "No deadline",
                },
              ]}
            />
            <p className="m-0 text-body-sm text-ink-2">
              If you&apos;re hired, the client puts the money in a{" "}
              <TermHint term="paymentHold">payment hold</TermHint> before you start, so you know it
              is there.
            </p>
            <Field
              label="Your Proposal"
              hint={
                fieldError
                  ? undefined
                  : `Say how you'd do the job and how long it would take. ${trimmedLength}/${PROPOSAL_MAX}`
              }
              error={fieldError ?? undefined}
            >
              <TextArea
                rows={7}
                value={proposal}
                maxLength={PROPOSAL_MAX + 200}
                onChange={(event) => {
                  setProposal(event.target.value);
                  setFieldError(null);
                }}
                placeholder="Hi! I've done similar work for… I can deliver in… I'd start by…"
              />
            </Field>
            <ShowcaseWorkSelector
              freelancerWallet={walletIdentity.walletAddress}
              selectedEscrowId={showcasedWorkEscrowId}
              onSelectedEscrowIdChange={setShowcasedWorkEscrowId}
            />
          </>
        ) : (
          <>
            <p className="m-0 text-body-sm text-ink-2">This is what the client will see.</p>
            <div className="grid gap-3 rounded-hr-lg border border-line bg-surface p-4">
              <div className="flex items-start gap-3">
                <Avatar name={myName} src={me?.avatarUrl ?? null} size="md" />
                <div className="min-w-0">
                  <p className="m-0 truncate text-[15px] leading-[22px] font-semibold text-ink">
                    {myName}
                  </p>
                  {mySkills.length > 0 ? (
                    <p className="m-0 truncate text-caption text-ink-2">{mySkills.join(", ")}</p>
                  ) : null}
                </div>
              </div>
              <p className="m-0 text-body-sm whitespace-pre-line text-ink">{proposal.trim()}</p>
              {showcasedWorkEscrowId ? (
                <p className="m-0 text-caption text-ink-2">Includes one piece of past work.</p>
              ) : null}
            </div>
            {!me?.name ? (
              <p className="m-0 text-caption text-ink-3">
                Add your name and skills to your profile so clients know who you are.
              </p>
            ) : null}
            {submitError ? (
              <Notice tone="danger" title="Proposal Not Sent">
                {submitError}
              </Notice>
            ) : null}
          </>
        )}
      </Modal>
    );

  return (
    <div>
      {statusLine ?? (
        <Button type="button" onClick={() => setIsOpen(true)}>
          {proposal.trim() ? "Continue Your Proposal" : "Apply for This Job"}
        </Button>
      )}
      {dialog}
    </div>
  );
}
