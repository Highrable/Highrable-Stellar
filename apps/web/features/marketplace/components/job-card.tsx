import { formatAssetLabel } from "@/core/stellar/assets";
import { isNativeXlmEscrowAsset } from "@/core/stellar/payment-assets";
import { formatAmount } from "@/features/dashboard/lib/format";
import { DeadlineBadge } from "@/features/deadlines";
import { getMarketplaceStatusMeta } from "@/features/marketplace/lib/escrow-status";
import { getJobSafetyLabel, getJobSafetyStatus } from "@/features/marketplace/lib/job-safety";
import { isSameWallet, shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { useAppMode } from "@/features/mode";
import { HighrableV2IconNotice } from "@repo/ui/components/highrable/v2-marketing";
import { Button } from "@repo/ui/components/ui/button";
import Link from "next/link";
import React from "react";

import type { TConvexDoc } from "@repo/convex-client";

import { JobSafetyBadge } from "./job-safety-badge";
import { StatusBadge } from "./status-badge";

export function JobCard({
  job,
  escrow,
  connectedWallet,
  onApply,
  isApplying,
  hasApplied,
  isCheckingApplicationStatus,
}: {
  job: TConvexDoc<"jobs">;
  escrow?: TConvexDoc<"escrows"> | null;
  connectedWallet: string | null;
  onApply: (jobId: string) => void;
  isApplying: boolean;
  hasApplied: boolean;
  isCheckingApplicationStatus: boolean;
}) {
  const jobType = job.jobType ?? "micro_gig";
  const isMilestoneProject = jobType === "milestone_project";
  const isNativeXlmJob = isNativeXlmEscrowAsset(job.asset);
  const { mode } = useAppMode();
  const canApply =
    mode === "freelancer" &&
    !isMilestoneProject &&
    !!connectedWallet &&
    !hasApplied &&
    !isCheckingApplicationStatus &&
    !isSameWallet(connectedWallet, job.clientWallet) &&
    (job.status === "open" || (job.status === "funded" && !job.selectedFreelancerWallet));
  const safetyStatus = getJobSafetyStatus({ job, escrow });
  const marketplaceStatus = escrow?.status ?? job.status;
  const shouldShowMarketplaceStatusBadge =
    getJobSafetyLabel(safetyStatus.status) !== getMarketplaceStatusMeta(marketplaceStatus).label;

  return (
    <li className="flex flex-col gap-4 rounded-hr-lg border border-line bg-surface px-4 py-4 transition-colors hover:border-line-strong sm:flex-row sm:items-start sm:gap-6 sm:px-6 sm:py-5">
      <div className="min-w-0 flex-1 space-y-1.5">
        <Link
          href={`/marketplace/jobs/${job._id}`}
          className="block text-[18px] leading-snug font-semibold text-ink hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          {job.title}
        </Link>
        <p className="line-clamp-2 text-body-sm text-ink-2">{job.description}</p>

        <div className="flex w-fit flex-wrap items-center gap-x-2 gap-y-1 pt-1">
          <JobSafetyBadge status={safetyStatus.status} />
          {shouldShowMarketplaceStatusBadge && <StatusBadge label={marketplaceStatus} />}
          {isMilestoneProject ? (
            <span className="text-caption text-ink-2">Milestone Project</span>
          ) : (
            <DeadlineBadge
              deadlineAt={job.deadlineAt}
              submittedAt={job.submittedAt}
              completedAt={job.completedAt}
              approvedAt={job.approvedAt}
              escrowStatus={escrow?.status}
              workStatus={job.status}
              compact
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2">
          <span>
            <span className="text-ink-3">Client </span>
            <Link
              href={`/clients/${encodeURIComponent(job.clientWallet)}`}
              className="font-mono text-ink hover:text-accent-text hover:underline"
            >
              {shortenWalletAddress(job.clientWallet)}
            </Link>
          </span>
          {job.selectedFreelancerWallet ? (
            <span>
              <span className="text-ink-3">Freelancer </span>
              <span className="font-mono text-ink">
                {shortenWalletAddress(job.selectedFreelancerWallet)}
              </span>
            </span>
          ) : null}
          {isMilestoneProject ? <span>Apply to individual milestones on the job page</span> : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end sm:gap-3">
        <div className="sm:text-right">
          <p className="flex items-center gap-1 text-[18px] font-bold text-ink tabular-nums sm:justify-end">
            {formatAmount(job.totalBudget ?? job.budget)} {formatAssetLabel(job.asset)}
            {isNativeXlmJob ? (
              <span className="relative z-[1] inline-flex">
                <HighrableV2IconNotice
                  label="XLM volatility warning"
                  tone="warning"
                  message="This job is paid in XLM, whose price goes up and down. Its dollar value when paid out may differ from today."
                />
              </span>
            ) : null}
          </p>
          <p className="text-caption text-ink-3">
            {isMilestoneProject ? "Total Budget" : "Budget"}
          </p>
        </div>

        {canApply ? (
          <Button
            type="button"
            disabled={isApplying}
            onClick={() => onApply(job._id)}
            className="h-10 rounded-full px-5 font-semibold"
          >
            {isApplying ? "Applying…" : "Apply"}
          </Button>
        ) : null}
      </div>
    </li>
  );
}
