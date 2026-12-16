"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { showErrorToast, showSuccessToast, showWarningToast } from "@/features/common";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import { isSameWallet, shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation } from "convex/react";
import Link from "next/link";
import { useState } from "react";

import type { TMilestoneApplicationGate } from "../types";
import type { TConvexDoc, TConvexId } from "@repo/convex-client";

export function MilestoneApplicationsList({
  job,
  milestone,
  applicationGate,
  applications,
  isLoading,
}: {
  job: TConvexDoc<"jobs">;
  milestone: TConvexDoc<"milestones">;
  applicationGate: TMilestoneApplicationGate;
  applications: TConvexDoc<"applications">[] | undefined;
  isLoading: boolean;
}) {
  const walletIdentity = useHighrableWalletIdentity();
  const assignFreelancerToMilestone = useMutation(api.milestones.assignFreelancerToMilestone);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [selectingWallet, setSelectingWallet] = useState<string | null>(null);

  const isClient = isSameWallet(walletIdentity.walletAddress, job.clientWallet);
  const canAssign =
    walletIdentity.isConnected &&
    isClient &&
    milestone.status === "open" &&
    applicationGate.canApply;

  const handleAssign = async (freelancerWallet: string) => {
    if (!walletIdentity.walletAddress) {
      showWarningToast("Connect your wallet to assign a freelancer.");
      return;
    }

    setSelectionError(null);
    setSelectingWallet(freelancerWallet);

    try {
      await assignFreelancerToMilestone({
        milestoneId: milestone._id as TConvexId<"milestones">,
        clientWallet: walletIdentity.walletAddress,
        freelancerWallet,
      });
      showSuccessToast(`Freelancer ${shortenWalletAddress(freelancerWallet)} assigned.`);
    } catch (error) {
      const nextError = getReadableErrorMessage(
        error,
        "Couldn't assign the freelancer. Try again.",
      );
      setSelectionError(nextError);
      showErrorToast(nextError);
    } finally {
      setSelectingWallet(null);
    }
  };

  if (isLoading) {
    return <p className="text-sm text-ink-2">Loading milestone applications...</p>;
  }

  if (!applications || applications.length === 0) {
    return (
      <p className="rounded-hr-md border border-dashed border-line-strong bg-surface-sunken p-4 text-sm text-ink-2">
        No applications for this milestone yet.
      </p>
    );
  }

  return (
    <div className="divide-y rounded-md border">
      {applications.map((application) => {
        const isAssigned = isSameWallet(
          milestone.assignedFreelancerWallet,
          application.freelancerWallet,
        );

        return (
          <article key={application._id} className="px-3 py-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <Link
                  href={`/freelancers/${encodeURIComponent(application.freelancerWallet)}`}
                  className="font-mono text-sm text-ink hover:underline"
                >
                  {shortenWalletAddress(application.freelancerWallet)}
                </Link>
                <p className="text-xs text-ink-3">
                  Applied {new Date(application.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                {application.showcasedWorkEscrowId ? (
                  <Button asChild variant="ghost" className="h-8 px-3 text-sm">
                    <Link href={`/proof/${encodeURIComponent(application.showcasedWorkEscrowId)}`}>
                      View showcased work
                    </Link>
                  </Button>
                ) : null}
                {canAssign ? (
                  <Button
                    type="button"
                    disabled={selectingWallet === application.freelancerWallet || isAssigned}
                    onClick={() => void handleAssign(application.freelancerWallet)}
                    className="h-8 rounded-full px-3 text-sm disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isAssigned
                      ? "Assigned"
                      : selectingWallet === application.freelancerWallet
                        ? "Assigning..."
                        : "Assign"}
                  </Button>
                ) : null}
              </div>
            </div>
            <p className="mt-2 text-sm text-ink-2">{application.proposal}</p>
          </article>
        );
      })}

      {selectionError ? (
        <p role="alert" className="px-3 py-2 text-sm text-danger-text">
          {selectionError}
        </p>
      ) : null}
    </div>
  );
}
