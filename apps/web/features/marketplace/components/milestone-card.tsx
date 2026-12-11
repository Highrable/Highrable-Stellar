"use client";

import { formatAssetLabel } from "@/core/stellar/assets";
import { formatAmount } from "@/features/dashboard/lib/format";
import { DeadlineBadge } from "@/features/deadlines";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { ModeOnly } from "@/features/mode";
import { api } from "@repo/convex-client";
import { useQuery } from "convex/react";
import Link from "next/link";

import type { TMilestoneApplicationGate } from "../types";
import type { TConvexDoc, TConvexId } from "@repo/convex-client";

import { ApplyToMilestoneForm } from "./apply-to-milestone-form";
import { MilestoneActionPanel } from "./milestone-action-panel";
import { MilestoneApplicationsList } from "./milestone-applications-list";
import { MilestoneContinuationPanel } from "./milestone-continuation-panel";
import { StatusBadge } from "./status-badge";
import { TrustSafetyNotice } from "./trust-safety-notice";

export function MilestoneCard({
  job,
  milestone,
  applicationGate,
}: {
  job: TConvexDoc<"jobs">;
  milestone: TConvexDoc<"milestones">;
  applicationGate: TMilestoneApplicationGate;
}) {
  const applications = useQuery(api.applications.listApplicationsByMilestone, {
    milestoneId: milestone._id as TConvexId<"milestones">,
  });
  const escrow = useQuery(api.escrows.getEscrowByMilestoneId, {
    milestoneId: milestone._id as TConvexId<"milestones">,
  });
  const safeApplications = applications ?? [];
  const isFunded =
    milestone.status === "funded" ||
    milestone.status === "submitted" ||
    milestone.status === "released";

  return (
    <article className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h3 className="text-lg font-semibold text-ink">
            <span className="mr-2 font-normal text-ink-3">{milestone.order}.</span>
            {milestone.title}
          </h3>
          {milestone.description ? (
            <p className="text-sm leading-relaxed text-ink-2">{milestone.description}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-3">
          <StatusBadge label={milestone.status} />
          {milestone.escrowId ? (
            <Link
              href={`/proof/${encodeURIComponent(milestone.escrowId)}`}
              className="text-xs font-medium text-accent-text hover:underline"
            >
              Payment proof
            </Link>
          ) : null}
        </div>
      </div>

      <dl className="grid gap-2 text-sm sm:grid-cols-3">
        <div className="rounded-hr-md bg-surface-sunken px-3 py-2">
          <dt className="text-xs text-ink-2">Amount</dt>
          <dd className="font-medium text-ink">
            {formatAmount(milestone.amount)} {formatAssetLabel(milestone.asset)}
          </dd>
        </div>
        <div className="rounded-hr-md bg-surface-sunken px-3 py-2">
          <dt className="text-xs text-ink-2">Assigned freelancer</dt>
          <dd className="font-medium text-ink">
            {milestone.assignedFreelancerWallet ? (
              <Link
                href={`/freelancers/${encodeURIComponent(milestone.assignedFreelancerWallet)}`}
                className="font-mono hover:underline"
              >
                {shortenWalletAddress(milestone.assignedFreelancerWallet)}
              </Link>
            ) : (
              shortenWalletAddress(milestone.assignedFreelancerWallet)
            )}
          </dd>
        </div>
        <div className="rounded-hr-md bg-surface-sunken px-3 py-2">
          <dt className="text-xs text-ink-2">Applications</dt>
          <dd className="font-medium text-ink">{safeApplications.length}</dd>
        </div>
      </dl>

      <DeadlineBadge
        deadlineAt={milestone.deadlineAt}
        submittedAt={milestone.submittedAt}
        completedAt={milestone.completedAt}
        approvedAt={milestone.approvedAt}
        escrowStatus={escrow?.status}
        workStatus={milestone.status}
      />

      {!isFunded ? <TrustSafetyNotice type="unfunded" compact /> : null}

      <div className="space-y-6">
        <div className="space-y-4">
          <MilestoneContinuationPanel
            job={job}
            milestone={milestone}
            applicationGate={applicationGate}
          />
          <ModeOnly mode="freelancer">
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-ink">Apply for This Milestone</h4>
              <ApplyToMilestoneForm
                job={job}
                milestone={milestone}
                applicationGate={applicationGate}
                applications={safeApplications}
              />
            </div>
          </ModeOnly>
          <ModeOnly mode="client">
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-ink">People who applied</h4>
              <MilestoneApplicationsList
                job={job}
                milestone={milestone}
                applicationGate={applicationGate}
                applications={applications}
                isLoading={applications === undefined}
              />
            </div>
          </ModeOnly>
        </div>

        <MilestoneActionPanel
          job={job}
          milestone={milestone}
          applicationGate={applicationGate}
          escrow={escrow}
          applications={safeApplications}
        />
      </div>
    </article>
  );
}
