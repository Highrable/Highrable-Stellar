"use client";

import { getRequiredEscrowActionConfig } from "@/core/config/stellar-contracts";
import { formatAssetLabel } from "@/core/stellar/assets";
import { assignFreelancerOnChain } from "@/core/stellar/escrow-contract";
import {
  isPendingStellarTransactionError,
  normalizeStellarError,
} from "@/core/stellar/transaction";
import { getWalletNetworkMismatchMessage, isWalletOnConfiguredNetwork } from "@/core/wallet/config";
import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { useWallet } from "@/core/wallet/hooks/use-wallet";
import { showSuccessToast, showWarningToast } from "@/features/common";
import { toFriendlyError } from "@/features/common/lib/friendly-error";
import { formatAmount } from "@/features/dashboard/lib/format";
import { getReadableErrorMessage } from "@/features/marketplace/lib/errors";
import { isSameWallet, shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { api } from "@repo/convex-client";
import { DetailList } from "@repo/ui/components/highrable/core/detail-list";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { ConfirmDialog } from "@repo/ui/components/highrable/modals/confirm-dialog";
import { Modal } from "@repo/ui/components/highrable/modals/modal";
import { Avatar } from "@repo/ui/components/highrable/social/avatar";
import { Button } from "@repo/ui/components/ui/button";
import { useMutation, useQuery } from "convex/react";
import { Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import type { TConvexDoc, TConvexId } from "@repo/convex-client";

interface IApplicationsListProps {
  readonly job: TConvexDoc<"jobs">;
  readonly escrow: TConvexDoc<"escrows"> | null | undefined;
  readonly applications: TConvexDoc<"applications">[] | undefined;
  readonly isLoading: boolean;
  readonly onSelected: () => void;
}

export function ApplicationsList({
  job,
  escrow,
  applications,
  isLoading,
  onSelected,
}: IApplicationsListProps) {
  const { address, signTransaction, walletState } = useWallet();
  const walletIdentity = useHighrableWalletIdentity();
  const selectFreelancer = useMutation(api.jobs.selectFreelancer);
  const assignFreelancerToEscrow = useMutation(api.escrows.assignFreelancerToEscrow);
  const createTransaction = useMutation(api.transactions.createTransaction);
  const updateTransactionStatus = useMutation(api.transactions.updateTransactionStatus);
  const [selectionError, setSelectionError] = useState<string | null>(null);
  const [selectingWallet, setSelectingWallet] = useState<string | null>(null);
  const [hireTarget, setHireTarget] = useState<{ wallet: string; name: string } | null>(null);

  const isClient = isSameWallet(walletIdentity.walletAddress, job.clientWallet);
  const isPreFundedOpenEscrow =
    job.status === "funded" &&
    !job.selectedFreelancerWallet &&
    escrow?.status === "funded" &&
    !escrow.freelancerWallet;
  const canSelectFreelancer =
    walletIdentity.isConnected && isClient && (job.status === "open" || isPreFundedOpenEscrow);
  const applicationCount = applications?.length ?? 0;

  const assignPreFundedEscrow = async (freelancerWallet: string) => {
    if (!address || !escrow?.escrowId) {
      throw new Error("Payment Hold record is missing the on the network payment hold ID.");
    }

    if (
      !walletIdentity.canSignEscrowTransactions ||
      walletIdentity.walletType === "passkey_smart_account"
    ) {
      throw new Error(
        "Assigning a pre-funded open payment hold from passkey mode is not supported in this phase. Use the standard create payment hold flow.",
      );
    }

    if (!isWalletOnConfiguredNetwork(walletState)) {
      throw new Error(getWalletNetworkMismatchMessage("assigning a freelancer"));
    }

    if (walletState.isFunded === false) {
      throw new Error(
        "Fund your Stellar testnet account with Friendbot before assigning payment hold.",
      );
    }

    if (walletState.canWriteContracts === false) {
      throw new Error("This wallet cannot sign payment hold contract actions right now.");
    }

    const config = getRequiredEscrowActionConfig();
    const clientRequestId = `assign_freelancer:${job._id}:${freelancerWallet}:${Date.now()}`;

    await createTransaction({
      walletAddress: address,
      type: "assign_freelancer",
      clientRequestId,
      escrowId: escrow.escrowId,
      jobId: job._id as TConvexId<"jobs">,
      status: "pending",
    });

    let confirmedTxHash: string | null = null;

    try {
      const result = await assignFreelancerOnChain({
        rpcUrl: config.rpcUrl,
        networkPassphrase: config.networkPassphrase,
        escrowContractId: config.escrowContractId,
        sourceAddress: address,
        signTransaction,
        operationId: clientRequestId,
        client: job.clientWallet,
        freelancer: freelancerWallet,
        escrowId: escrow.escrowId,
      });
      confirmedTxHash = result.txHash;

      await assignFreelancerToEscrow({
        jobId: job._id as TConvexId<"jobs">,
        clientWallet: address,
        freelancerWallet,
        txHash: confirmedTxHash,
      });

      await updateTransactionStatus({
        clientRequestId,
        txHash: confirmedTxHash,
        status: "success",
      });
    } catch (error) {
      const errorMessage = normalizeStellarError(error);
      const failedTxHash =
        typeof error === "object" &&
        error !== null &&
        "txHash" in error &&
        typeof error.txHash === "string"
          ? error.txHash
          : confirmedTxHash || undefined;

      await updateTransactionStatus({
        clientRequestId,
        ...(failedTxHash ? { txHash: failedTxHash } : {}),
        status: isPendingStellarTransactionError(error) ? "pending" : "failed",
        errorMessage,
      });

      throw new Error(
        confirmedTxHash
          ? `Freelancer was assigned on Stellar, but the local escrow record could not be updated. Transaction: ${confirmedTxHash}. ${errorMessage}`
          : errorMessage,
      );
    }
  };

  const handleSelectFreelancer = async (freelancerWallet: string, displayName: string) => {
    if (!walletIdentity.walletAddress) {
      showWarningToast("Connect your wallet to hire a freelancer.");
      return false;
    }

    setSelectionError(null);
    setSelectingWallet(freelancerWallet);

    try {
      if (isPreFundedOpenEscrow) {
        await assignPreFundedEscrow(freelancerWallet);
      } else {
        await selectFreelancer({
          jobId: job._id as TConvexId<"jobs">,
          clientWallet: walletIdentity.walletAddress,
          freelancerWallet,
        });
      }
      showSuccessToast(
        isPreFundedOpenEscrow
          ? `${displayName} hired. The payment hold is now assigned to them.`
          : `${displayName} hired. Next, agree on the terms and fund the payment.`,
      );
      onSelected();
      return true;
    } catch (error) {
      setSelectionError(
        getReadableErrorMessage(error, "Couldn't hire this freelancer. Please try again."),
      );
      return false;
    } finally {
      setSelectingWallet(null);
    }
  };

  const friendly = selectionError
    ? toFriendlyError(new Error(selectionError), "Couldn't hire this freelancer.")
    : null;
  const isUncertain = friendly?.moneyMoved === "unknown";
  const isHiring = hireTarget !== null && selectingWallet === hireTarget.wallet;

  if (isLoading) {
    return (
      <section className="space-y-3" aria-label="Loading applicants">
        <SkeletonGroup label="Loading applicants">
          <Skeleton variant="title" width="30%" />
          <Skeleton variant="media" height={88} />
          <Skeleton variant="media" height={88} />
        </SkeletonGroup>
      </section>
    );
  }

  if (!applications || applications.length === 0) {
    return (
      <section className="space-y-3" aria-label="Applicants">
        <h2 className="text-section-title text-ink">Applicants</h2>
        <EmptyState
          icon={Users}
          title="No Proposals Yet"
          description={
            job.status === "open"
              ? "Freelancers can apply while the job is open. Share the job link to reach more people."
              : "No one applied to this job."
          }
          action={
            job.status === "open" ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard?.writeText(window.location.href).then(
                    () => showSuccessToast("Job link copied."),
                    () => showWarningToast("Couldn't copy the link. Copy it from the address bar."),
                  );
                }}
              >
                Copy Job Link
              </Button>
            ) : null
          }
        />
      </section>
    );
  }

  const amountLabel = `${formatAmount(job.budget)} ${formatAssetLabel(job.asset)}`;

  return (
    <section className="space-y-3" aria-label={`Applicants (${applicationCount})`}>
      <h2 className="text-section-title text-ink">
        Applicants <span className="text-body-sm font-normal text-ink-3">{applicationCount}</span>
      </h2>
      <ul className="m-0 list-none divide-y divide-line rounded-hr-lg border border-line bg-surface p-0">
        {applications.map((application) => (
          <ApplicantRow
            key={application._id}
            application={application}
            canHire={canSelectFreelancer}
            isHiring={selectingWallet === application.freelancerWallet}
            onHire={(name) => {
              setSelectionError(null);
              setHireTarget({ wallet: application.freelancerWallet, name });
            }}
          />
        ))}
      </ul>

      <ConfirmDialog
        open={hireTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isHiring) {
            setHireTarget(null);
            setSelectionError(null);
          }
        }}
        title={`Hire ${hireTarget?.name ?? "This Freelancer"}?`}
        description={
          isPreFundedOpenEscrow
            ? `The payment is already on hold. One wallet approval assigns it to ${hireTarget?.name ?? "them"}.`
            : `Next, you agree on the terms and fund the payment so ${hireTarget?.name ?? "they"} can start.`
        }
        confirmLabel={isUncertain ? "Check Status" : friendly ? "Try Again" : "Hire"}
        pending={isHiring}
        pendingLabel={isPreFundedOpenEscrow ? undefined : "Hiring…"}
        locked={isHiring && isPreFundedOpenEscrow}
        onConfirm={() => {
          if (!hireTarget) return;
          if (isUncertain) {
            window.location.reload();
            return;
          }
          void handleSelectFreelancer(hireTarget.wallet, hireTarget.name).then((hired) => {
            if (hired) setHireTarget(null);
          });
        }}
      >
        {friendly ? (
          <Notice tone={isUncertain ? "warning" : "danger"} title={friendly.title}>
            {friendly.description}
            {friendly.fix ? ` ${friendly.fix}` : ""}
          </Notice>
        ) : null}
        <DetailList
          items={[
            { label: "Job", value: job.title },
            { label: "Budget", value: amountLabel },
            {
              label: "Deadline",
              value: job.deadlineAt ? new Date(job.deadlineAt).toLocaleDateString() : "No deadline",
            },
          ]}
        />
        <p className="m-0 text-body-sm text-ink-2">
          The job stops taking new applications once you hire.
        </p>
      </ConfirmDialog>
    </section>
  );
}

interface IApplicantRowProps {
  readonly application: TConvexDoc<"applications">;
  readonly canHire: boolean;
  readonly isHiring: boolean;
  readonly onHire: (name: string) => void;
}

/** One applicant: who they are, a preview of their proposal, and the actions. */
function ApplicantRow({ application, canHire, isHiring, onHire }: IApplicantRowProps) {
  const [isProposalOpen, setIsProposalOpen] = useState(false);
  const user = useQuery(api.users.queries.getUserByWallet, {
    walletAddress: application.freelancerWallet,
  });
  const shortWallet = shortenWalletAddress(application.freelancerWallet);
  const name = user?.name?.trim() || shortWallet;
  const skills = (user?.coreSkills?.length ? user.coreSkills : (user?.skills ?? [])).slice(0, 3);
  const appliedOn = new Date(application.createdAt).toLocaleDateString();
  const profileHref = `/freelancers/${encodeURIComponent(application.freelancerWallet)}`;

  return (
    <li className="grid gap-3 px-4 py-4">
      <div className="flex items-start gap-3">
        <Avatar name={name} src={user?.avatarUrl ?? null} size="md" />
        <div className="min-w-0 flex-1">
          <Link
            href={profileHref}
            className="block truncate text-[15px] leading-[22px] font-semibold text-ink hover:underline"
          >
            {name}
          </Link>
          {skills.length > 0 ? (
            <p className="m-0 truncate text-caption text-ink-2">{skills.join(", ")}</p>
          ) : null}
          <p className="m-0 text-caption text-ink-3">Applied {appliedOn}</p>
        </div>
      </div>

      <p className="m-0 line-clamp-2 text-body-sm whitespace-pre-line text-ink">
        {application.proposal}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setIsProposalOpen(true)}>
          Read Proposal
        </Button>
        {application.showcasedWorkEscrowId ? (
          <Button asChild variant="ghost" size="sm">
            <Link href={`/proof/${encodeURIComponent(application.showcasedWorkEscrowId)}`}>
              Showcased Work
            </Link>
          </Button>
        ) : null}
        {canHire ? (
          <Button
            type="button"
            size="sm"
            className="ml-auto"
            onClick={() => onHire(name)}
            disabled={isHiring}
            aria-label={`Hire ${name}`}
          >
            {isHiring ? "Hiring…" : "Hire"}
          </Button>
        ) : null}
      </div>

      <Modal
        open={isProposalOpen}
        onOpenChange={setIsProposalOpen}
        size="md"
        title={name === shortWallet ? "Proposal" : `${name}'s Proposal`}
        description={`Applied ${appliedOn}${name === shortWallet ? "" : ` · ${shortWallet}`}`}
        footer={
          <>
            <Button asChild variant="outline">
              <Link href={profileHref}>View Profile</Link>
            </Button>
            {canHire ? (
              <Button
                type="button"
                onClick={() => {
                  setIsProposalOpen(false);
                  onHire(name);
                }}
                disabled={isHiring}
              >
                Hire
              </Button>
            ) : null}
          </>
        }
      >
        <p className="m-0 text-body leading-relaxed whitespace-pre-line text-ink">
          {application.proposal}
        </p>
      </Modal>
    </li>
  );
}
