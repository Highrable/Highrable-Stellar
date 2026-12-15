"use client";

import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { AgreementReferenceCard } from "@/features/work-agreements/components";
import { api } from "@repo/convex-client";
import { Field } from "@repo/ui/components/highrable/core/field";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { TextArea } from "@repo/ui/components/highrable/forms/text-input";
import { ConfirmDialog } from "@repo/ui/components/highrable/modals/confirm-dialog";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation, useQuery } from "convex/react";
import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import React from "react";

import type { TConvexDoc } from "@repo/convex-client";

interface ICancellationNoticeProps {
  readonly eligibility:
    | {
        blocked: boolean;
        reason: string | null;
        warnings: string[];
        suggestedAction: string;
        latestProof?: { proofHash?: string; submittedAt?: number };
      }
    | null
    | undefined;
}

interface ICancellationTimelineProps {
  readonly cancellationRequestId: TConvexDoc<"cancellationRequests">["_id"];
}

interface IFreelancerCancellationResponsePanelProps {
  readonly request: TConvexDoc<"cancellationRequests">;
}

/** What the checks found before cancelling: why it's blocked, or what to know first. */
export function CancellationEligibilityNotice({ eligibility }: ICancellationNoticeProps) {
  if (!eligibility) return null;
  const hasDetails =
    Boolean(eligibility.reason) ||
    Boolean(eligibility.latestProof?.submittedAt) ||
    eligibility.warnings.length > 0;
  if (!eligibility.blocked && !hasDetails) return null;

  return (
    <Notice
      tone={eligibility.blocked ? "danger" : "warning"}
      title={eligibility.blocked ? "You Can't Cancel Right Now" : "Before You Cancel"}
    >
      <div className="grid gap-1.5">
        {eligibility.reason ? <p className="m-0">{eligibility.reason}</p> : null}
        {eligibility.latestProof?.submittedAt ? (
          <p className="m-0">
            Work was sent on {new Date(eligibility.latestProof.submittedAt).toLocaleString()}.
          </p>
        ) : null}
        {eligibility.warnings.length > 0 ? (
          <ul className="m-0 grid gap-1 pl-5">
            {eligibility.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </Notice>
  );
}

/** Just the reason cancelling is blocked, for places that don't show the full notice. */
export function CancellationActionGuardNotice({ eligibility }: ICancellationNoticeProps) {
  if (!eligibility?.blocked) return null;
  return (
    <Notice tone="danger">{eligibility.reason ?? "Cancelling isn't available right now."}</Notice>
  );
}

export function CancellationTimeline({ cancellationRequestId }: ICancellationTimelineProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const timeline = useQuery(
    api.cancellations.getCancellationTimeline,
    walletIdentity.walletAddress
      ? { cancellationRequestId, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  );

  if (!timeline || timeline.length === 0) return null;

  return (
    <section className="grid gap-2">
      <h4 className="m-0 text-label text-ink">History</h4>
      <ol className="m-0 divide-y divide-line rounded-hr-md border border-line p-0">
        {timeline.map((event) => {
          const explorerUrl = event.transactionHash
            ? getTxExplorerUrl(event.transactionHash)
            : null;
          return (
            <li
              key={event._id}
              className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
            >
              <div className="min-w-0">
                <p className="m-0 text-body-sm text-ink">{event.message}</p>
                {explorerUrl ? (
                  <a
                    href={explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-caption text-ink-2 underline underline-offset-4 hover:text-ink"
                  >
                    View on Stellar
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </a>
                ) : event.transactionHash ? (
                  <p className="m-0 font-mono text-caption break-all text-ink-3">
                    {event.transactionHash}
                  </p>
                ) : null}
              </div>
              <span className="shrink-0 text-caption text-ink-3">
                {new Date(event.createdAt).toLocaleString()}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function CancellationAgreementContext({
  cancellationRequestId,
}: ICancellationTimelineProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const context = useQuery(
    api.work_agreements.getAgreementContextForCancellation,
    walletIdentity.walletAddress
      ? { cancellationRequestId, viewerWallet: walletIdentity.walletAddress }
      : "skip",
  );

  return (
    <AgreementReferenceCard
      context={context}
      emptyMessage="No accepted agreement was attached to this cancellation request."
    />
  );
}

export function FreelancerCancellationResponsePanel({
  request,
}: IFreelancerCancellationResponsePanelProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const respond = useMutation(api.cancellations.respondToCancellationRequest);
  const [message, setMessage] = useState("");
  const [pendingResponse, setPendingResponse] = useState<"accepted" | "rejected" | null>(null);
  const [confirming, setConfirming] = useState<"accepted" | "rejected" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canRespond =
    walletIdentity.walletAddress === request.freelancerWallet &&
    request.status === "pending_freelancer_response" &&
    request.freelancerResponseStatus === "pending";

  if (!canRespond) return null;

  const submitResponse = async (responseStatus: "accepted" | "rejected") => {
    setPendingResponse(responseStatus);
    setError(null);
    try {
      await respond({
        cancellationRequestId: request._id,
        freelancerWallet: walletIdentity.walletAddress!,
        freelancerWalletType: walletIdentity.walletType ?? "external_wallet",
        responseStatus,
        responseMessage:
          message.trim() || (responseStatus === "accepted" ? "Accepted." : "Rejected."),
      });
      setMessage("");
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Your answer couldn't be sent. Try again.",
      );
    } finally {
      setPendingResponse(null);
      setConfirming(null);
    }
  };

  return (
    <section className="grid gap-3 rounded-hr-md border border-line bg-surface p-4">
      <div className="grid gap-1">
        <h4 className="m-0 text-card-title text-ink">The Client Wants to Cancel</h4>
        <p className="m-0 text-body-sm text-ink-2">
          Accept to let the client cancel, or decline to keep the job going.
        </p>
      </div>
      <Field label="Message to the Client" optional>
        <TextArea value={message} onChange={(event) => setMessage(event.target.value)} rows={3} />
      </Field>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={pendingResponse !== null}
          onClick={() => setConfirming("rejected")}
        >
          Decline
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={pendingResponse !== null}
          onClick={() => setConfirming("accepted")}
        >
          Accept Cancellation
        </Button>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open && pendingResponse === null) setConfirming(null);
        }}
        title={confirming === "accepted" ? "Accept the Cancellation?" : "Decline the Cancellation?"}
        description={
          confirming === "accepted"
            ? "The client can then cancel the job and the payment hold. This can't be undone."
            : "The job stays active, and the client sees your answer."
        }
        confirmLabel={confirming === "accepted" ? "Accept Cancellation" : "Decline"}
        cancelLabel="Go Back"
        tone={confirming === "accepted" ? "danger" : "primary"}
        pending={pendingResponse !== null}
        pendingLabel={confirming === "accepted" ? "Accepting…" : "Declining…"}
        onConfirm={() => {
          if (confirming) void submitResponse(confirming);
        }}
      />
    </section>
  );
}
