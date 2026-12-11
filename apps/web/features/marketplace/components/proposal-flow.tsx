"use client";

/**
 * ProposalFlow: the one "apply" window, used from the job page, the Find Work
 * list and a single milestone.
 *
 * 1. Write Your Proposal: `recap` and `note` about the work, the proposal
 *    (10 to 1,000 characters) and optional past work.
 * 2. Review and Send: what the client will see.
 * Then "Proposal Sent" with `sentNext`.
 *
 * The parent owns the text (so closing the window keeps it) and the sending
 * (`onSend` resolves `true` when the application was saved). This window only
 * checks the length and shows the steps.
 */

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { sanitizeMultilineInput } from "@/features/common";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Outcome } from "@repo/ui/components/highrable/core/outcome";
import { Steps } from "@repo/ui/components/highrable/core/steps";
import { TextArea } from "@repo/ui/components/highrable/forms/text-input";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { Avatar } from "@repo/ui/components/highrable/social/avatar";
import { Button } from "@repo/ui/components/ui/button";
import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { z } from "zod";

import type { ReactNode } from "react";

import { ShowcaseWorkSelector } from "./showcase-work-selector";

export const PROPOSAL_MIN = 10;
export const PROPOSAL_MAX = 1000;

export const PROPOSAL_SCHEMA = z
  .string()
  .transform(sanitizeMultilineInput)
  .pipe(z.string().min(PROPOSAL_MIN, "Write at least 10 characters about how you'd do the job."))
  .pipe(z.string().max(PROPOSAL_MAX, "Keep your proposal under 1,000 characters."));

const STEPS = [
  { id: "write", title: "Write Your Proposal" },
  { id: "review", title: "Review and Send" },
] as const;

type TStep = (typeof STEPS)[number]["id"] | "sent";

interface IProposalFlowProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  /** e.g. "Apply to Logo for a bakery". */
  readonly title: string;
  /** Budget, deadline and similar facts. */
  readonly recap?: ReactNode;
  /** One line about the payment hold or the milestone. */
  readonly note?: ReactNode;
  readonly proposal: string;
  readonly onProposalChange: (value: string) => void;
  readonly showcasedWorkEscrowId: string | null;
  readonly onShowcasedWorkChange: (escrowId: string | null) => void;
  readonly isSubmitting: boolean;
  /** Why the last send failed, in plain words. */
  readonly errorMessage: string | null;
  /** Return false to stop before the review (e.g. to finish onboarding first). */
  readonly onBeforeReview?: () => boolean;
  /** Saves the application with the cleaned-up proposal; resolves `true` on success. */
  readonly onSend: (proposal: string, showcasedWorkEscrowId: string | null) => Promise<boolean>;
  readonly sentDescription: string;
  readonly sentNext: readonly string[];
}

export function ProposalFlow({
  open,
  onOpenChange,
  title,
  recap,
  note,
  proposal,
  onProposalChange,
  showcasedWorkEscrowId,
  onShowcasedWorkChange,
  isSubmitting,
  errorMessage,
  onBeforeReview,
  onSend,
  sentDescription,
  sentNext,
}: IProposalFlowProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const me = useQuery(
    api.users.queries.getUserByWallet,
    walletIdentity.walletAddress ? { walletAddress: walletIdentity.walletAddress } : "skip",
  );
  const [step, setStep] = useState<TStep>("write");
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);

  // Reopening after a sent proposal starts a fresh one.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && step === "sent") setStep("write");
  }

  const myName = me?.name?.trim() || shortenWalletAddress(walletIdentity.walletAddress);
  const mySkills = (me?.coreSkills?.length ? me.coreSkills : (me?.skills ?? [])).slice(0, 3);

  const check = () => {
    const parsed = PROPOSAL_SCHEMA.safeParse(proposal);
    if (!parsed.success) {
      setFieldError(parsed.error.issues[0]?.message ?? "Check your proposal.");
      setStep("write");
      return null;
    }
    setFieldError(null);
    return parsed.data;
  };

  const goToReview = () => {
    if (onBeforeReview && !onBeforeReview()) return;
    if (check() !== null) setStep("review");
  };

  const send = async () => {
    const cleaned = check();
    if (cleaned === null) return;
    if (await onSend(cleaned, showcasedWorkEscrowId)) setStep("sent");
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && isSubmitting) return;
    onOpenChange(next);
  };

  if (step === "sent") {
    return (
      <Modal
        open={open}
        onOpenChange={handleOpenChange}
        size="md"
        title="Proposal Sent"
        hideHeader
        footer={
          <>
            <Button asChild variant="outline">
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
            <Button onClick={() => handleOpenChange(false)}>Done</Button>
          </>
        }
      >
        <Outcome title="Proposal Sent" description={sentDescription} next={sentNext} />
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      size="lg"
      title={title}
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
          {recap}
          {note ? <div className="text-body-sm text-ink-2">{note}</div> : null}
          <Field
            label="Your Proposal"
            hint={
              fieldError
                ? undefined
                : `Say how you'd do the job and how long it would take. ${proposal.trim().length}/${PROPOSAL_MAX}`
            }
            error={fieldError ?? undefined}
          >
            <TextArea
              rows={7}
              value={proposal}
              maxLength={PROPOSAL_MAX + 200}
              onChange={(event) => {
                onProposalChange(event.target.value);
                setFieldError(null);
              }}
              placeholder="Hi! I've done similar work for… I can deliver in… I'd start by…"
            />
          </Field>
          <ShowcaseWorkSelector
            freelancerWallet={walletIdentity.walletAddress}
            selectedEscrowId={showcasedWorkEscrowId}
            onSelectedEscrowIdChange={onShowcasedWorkChange}
          />
        </>
      ) : (
        <>
          {errorMessage ? (
            <Notice tone="danger" title="Proposal Not Sent">
              {errorMessage}
            </Notice>
          ) : null}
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
          {me !== undefined && !me?.name ? (
            <p className="m-0 text-caption text-ink-3">
              Add your name and skills to your profile so clients know who you are.
            </p>
          ) : null}
        </>
      )}
    </Modal>
  );
}
