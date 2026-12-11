"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { showErrorToast, showSuccessToast } from "@/features/common";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import { isSameWallet, shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation } from "convex/react";
import { useState } from "react";

import type { TMilestoneApplicationGate } from "../types";
import type { TConvexDoc, TConvexId } from "@repo/convex-client";

interface IMilestoneContinuationPanelProps {
  job: TConvexDoc<"jobs">;
  milestone: TConvexDoc<"milestones">;
  applicationGate: TMilestoneApplicationGate;
}

type TPendingAction = "retain" | "replace" | "accept" | "reject";

export function MilestoneContinuationPanel({
  job,
  milestone,
  applicationGate,
}: IMilestoneContinuationPanelProps) {
  const walletIdentity = useHighrableWalletIdentity();
  const offerMilestoneContinuation = useMutation(api.milestones.offerMilestoneContinuation);
  const openMilestoneForReplacement = useMutation(api.milestones.openMilestoneForReplacement);
  const respondToMilestoneContinuation = useMutation(api.milestones.respondToMilestoneContinuation);
  const [pendingAction, setPendingAction] = useState<TPendingAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isClient =
    walletIdentity.isConnected && isSameWallet(walletIdentity.walletAddress, job.clientWallet);
  const isOfferedFreelancer =
    walletIdentity.isConnected &&
    isSameWallet(walletIdentity.walletAddress, applicationGate.continuationOfferFreelancerWallet);
  const canChooseContinuation =
    isClient && milestone.status === "open" && applicationGate.reason === "waiting_client_decision";
  const canRespondToOffer =
    isOfferedFreelancer &&
    milestone.status === "open" &&
    applicationGate.reason === "continuation_offer_pending";

  const runAction = async (action: TPendingAction, callback: () => Promise<unknown>) => {
    setPendingAction(action);
    setError(null);

    try {
      await callback();
      showSuccessToast("Milestone continuation updated.");
    } catch (caughtError) {
      const nextError = getReadableErrorMessage(
        caughtError,
        "Couldn't update this milestone. Try again.",
      );
      setError(nextError);
      showErrorToast(nextError);
    } finally {
      setPendingAction(null);
    }
  };

  if (
    milestone.order <= 1 ||
    (applicationGate.reason !== "waiting_client_decision" &&
      applicationGate.reason !== "continuation_offer_pending" &&
      applicationGate.reason !== "continuation_offer_rejected" &&
      applicationGate.reason !== "replacement_applications_open")
  ) {
    return null;
  }

  return (
    <div className="space-y-3 rounded-hr-md border border-line bg-surface-sunken p-3">
      <div>
        <h4 className="text-sm font-semibold text-foreground">Milestone continuation</h4>
        <p className="mt-1 text-sm text-ink-2">{applicationGate.message}</p>
      </div>

      {applicationGate.reason === "continuation_offer_rejected" ? (
        <p className="text-sm text-warning-text">
          {shortenWalletAddress(applicationGate.continuationOfferFreelancerWallet)} rejected the
          retain offer. Replacement applications are open.
        </p>
      ) : null}

      {applicationGate.reason === "replacement_applications_open" ? (
        <p className="text-sm text-success-text">Replacement applications are open.</p>
      ) : null}

      {canChooseContinuation ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={pendingAction !== null || !applicationGate.previousFreelancerWallet}
            onClick={() =>
              void runAction("retain", () =>
                offerMilestoneContinuation({
                  milestoneId: milestone._id as TConvexId<"milestones">,
                  clientWallet: walletIdentity.walletAddress ?? "",
                }),
              )
            }
            className="disabled:opacity-60"
          >
            {pendingAction === "retain" ? "Sending..." : "Keep the Previous Freelancer"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={pendingAction !== null}
            onClick={() =>
              void runAction("replace", () =>
                openMilestoneForReplacement({
                  milestoneId: milestone._id as TConvexId<"milestones">,
                  clientWallet: walletIdentity.walletAddress ?? "",
                }),
              )
            }
          >
            {pendingAction === "replace" ? "Opening..." : "Open applications"}
          </Button>
        </div>
      ) : null}

      {canRespondToOffer ? (
        <div className="space-y-2">
          <p className="text-sm text-ink-2">
            The client wants to retain you for milestone {milestone.order}.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={pendingAction !== null}
              onClick={() =>
                void runAction("accept", () =>
                  respondToMilestoneContinuation({
                    milestoneId: milestone._id as TConvexId<"milestones">,
                    freelancerWallet: walletIdentity.walletAddress ?? "",
                    response: "accepted",
                  }),
                )
              }
              className="disabled:opacity-60"
            >
              {pendingAction === "accept" ? "Accepting..." : "Accept offer"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pendingAction !== null}
              onClick={() =>
                void runAction("reject", () =>
                  respondToMilestoneContinuation({
                    milestoneId: milestone._id as TConvexId<"milestones">,
                    freelancerWallet: walletIdentity.walletAddress ?? "",
                    response: "rejected",
                  }),
                )
              }
            >
              {pendingAction === "reject" ? "Rejecting..." : "Reject offer"}
            </Button>
          </div>
        </div>
      ) : null}

      {applicationGate.reason === "continuation_offer_pending" && !canRespondToOffer ? (
        <p className="text-sm text-ink-2">
          Waiting for {shortenWalletAddress(applicationGate.continuationOfferFreelancerWallet)} to
          respond.
        </p>
      ) : null}

      {error ? (
        <p className="rounded-hr-md border border-danger-line bg-danger-soft px-3 py-2.5 text-body-sm text-danger-text">
          {error}
        </p>
      ) : null}
    </div>
  );
}
