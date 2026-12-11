"use client";

import { getTxExplorerUrl } from "@/core/stellar/explorer";
import { StatGrid, WorkList, WorkListRow, WorkMeta } from "@/features/common";
import { formatAmount, formatAsset } from "@/features/dashboard/lib/format";
import { StatusBadge } from "@/features/marketplace/components/status-badge";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { ProfessionalActivity } from "@/features/newsfeed/profile";
import {
  formatAssetAmountList,
  getReviewCompletionType,
  getWorkTypeLabel,
} from "@/features/profile/lib/profile-format";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { HighrableV2IconNotice } from "@repo/ui/components/highrable/v2-marketing";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import { Briefcase, Star, type LucideIcon } from "lucide-react";
import Link from "next/link";
import React from "react";

import type {
  TFreelancerProfileStats,
  TFreelancerRecentContract,
  TVerifiedFreelancerReview,
} from "@/features/profile/types";
import type { ReactNode } from "react";

interface IFreelancerReputationSectionProps {
  readonly stats: TFreelancerProfileStats;
  readonly reviews: readonly TVerifiedFreelancerReview[];
  readonly contracts: readonly TFreelancerRecentContract[];
  readonly walletAddress: string;
}

interface IStatItem {
  readonly label: string;
  readonly value: ReactNode;
  readonly helper: string;
}

type TReputationTab = readonly [
  value: "reviews" | "history" | "activity",
  label: string,
  count: string,
];

function getStatItems(stats: TFreelancerProfileStats): readonly IStatItem[] {
  const earnedValue = formatAssetAmountList(
    stats.totalEarnedByAsset,
    "No completed paid work yet.",
  );
  const pendingValue = formatAssetAmountList(stats.pendingEscrowByAsset, "0");
  const ratingValue =
    stats.averageRating === null ? "No ratings yet" : `${stats.averageRating.toFixed(1)} / 5`;

  return [
    { label: "Completed", value: stats.completedContracts, helper: "Paid jobs and milestones" },
    { label: "Quick Jobs", value: stats.completedMicroGigs, helper: "Completed and paid" },
    { label: "Milestones", value: stats.completedMilestones, helper: "Completed and paid" },
    { label: "Earned", value: earnedValue, helper: "Released to this freelancer" },
    { label: "On Hold", value: pendingValue, helper: "Funded or handed in" },
    {
      label: "Average Rating",
      value: ratingValue,
      helper: `${stats.totalReviews} verified review${stats.totalReviews === 1 ? "" : "s"}`,
    },
    {
      label: "Active",
      value: stats.activeContracts,
      helper: `${stats.activeMilestones} active milestone${stats.activeMilestones === 1 ? "" : "s"}`,
    },
    { label: "Reviews", value: stats.totalReviews, helper: "Left after payment release" },
  ];
}

function normalizeRating(rating: number): number | null {
  if (!Number.isFinite(rating)) return null;
  const rounded = Math.round(rating);
  return rounded >= 1 && rounded <= 5 ? rounded : null;
}

function ReputationEmptyState({
  icon,
  title,
  children,
}: {
  readonly icon: LucideIcon;
  readonly title: string;
  readonly children: ReactNode;
}) {
  return <EmptyState icon={icon} title={title} description={children} />;
}

function StatsPanel({ stats }: { readonly stats: TFreelancerProfileStats }) {
  const items = getStatItems(stats);
  return (
    <StatGrid
      items={items.map((item) => ({ label: item.label, value: item.value, note: item.helper }))}
    />
  );
}

function RatingStars({ rating }: { readonly rating: number | null }) {
  if (rating === null) {
    return <span className="text-caption text-ink-3">Not Rated</span>;
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-500" aria-label={`${rating} of 5`}>
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className="h-3.5 w-3.5"
          fill={index < rating ? "currentColor" : "none"}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      ))}
      <span className="ml-1.5 text-caption text-ink-2">{rating}/5</span>
    </span>
  );
}

function VerifiedReviewsPanel({
  reviews,
}: {
  readonly reviews: readonly TVerifiedFreelancerReview[];
}) {
  if (reviews.length === 0) {
    return (
      <ReputationEmptyState icon={Star} title="No Reviews Yet">
        No verified reviews yet. Reviews appear after paid payment hold completion.
      </ReputationEmptyState>
    );
  }

  return (
    <WorkList>
      {reviews.map((review) => {
        const safeRating = normalizeRating(review.rating);
        const title = review.milestoneTitle
          ? `${review.jobTitle} — ${review.milestoneTitle}`
          : review.jobTitle;

        return (
          <WorkListRow
            key={review.escrowId}
            href={`/marketplace/jobs/${review.jobId}`}
            title={title}
            amount={`${formatAmount(review.amount)} ${formatAsset(review.asset)}`}
            amountLabel="Paid"
            status={<RatingStars rating={safeRating} />}
            meta={
              <>
                <span>
                  {getReviewCompletionType(review.workType) === "milestone"
                    ? "Milestone"
                    : "Quick job"}
                </span>
                <WorkMeta label="Client">
                  <Link
                    href={`/clients/${encodeURIComponent(review.clientWallet)}`}
                    className="font-mono hover:underline"
                  >
                    {shortenWalletAddress(review.clientWallet)}
                  </Link>
                </WorkMeta>
                <Link
                  href={`/proof/${encodeURIComponent(review.escrowId)}`}
                  className="font-medium text-accent-text hover:underline"
                >
                  Payment Proof
                </Link>
                {review.txHash ? (
                  <a
                    href={getTxExplorerUrl(review.txHash)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="hover:underline"
                  >
                    Transaction
                  </a>
                ) : null}
              </>
            }
          >
            <p className="mt-2 text-body-sm text-ink-2">
              {review.reviewText || <span className="text-ink-3">No written review.</span>}
            </p>
          </WorkListRow>
        );
      })}
    </WorkList>
  );
}

function WorkHistoryPanel({
  contracts,
}: {
  readonly contracts: readonly TFreelancerRecentContract[];
}) {
  if (contracts.length === 0) {
    return (
      <ReputationEmptyState icon={Briefcase} title="No Work History Yet">
        No active or completed payment-backed contracts yet.
      </ReputationEmptyState>
    );
  }

  return (
    <WorkList>
      {contracts.map((contract) => (
        <WorkListRow
          key={contract.escrowId}
          href={`/marketplace/jobs/${contract.jobId}`}
          title={contract.jobTitle}
          subtitle={contract.milestoneTitle ? `Milestone: ${contract.milestoneTitle}` : undefined}
          amount={`${formatAmount(contract.amount)} ${formatAsset(contract.asset)}`}
          amountLabel="Amount"
          status={<StatusBadge label={contract.status} />}
          meta={
            <>
              <span>{getWorkTypeLabel(contract.workType)}</span>
              <WorkMeta label="Client">
                <Link
                  href={`/clients/${encodeURIComponent(contract.clientWallet)}`}
                  className="font-mono hover:underline"
                >
                  {shortenWalletAddress(contract.clientWallet)}
                </Link>
              </WorkMeta>
              <WorkMeta label="Updated">
                {new Date(contract.updatedAt).toLocaleDateString()}
              </WorkMeta>
              <Link
                href={`/proof/${encodeURIComponent(contract.escrowId)}`}
                className="font-medium text-accent-text hover:underline"
              >
                Payment Proof
              </Link>
              {contract.releaseTxHash ? (
                <a
                  href={getTxExplorerUrl(contract.releaseTxHash)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:underline"
                >
                  Release Transaction
                </a>
              ) : null}
            </>
          }
        />
      ))}
    </WorkList>
  );
}

export function FreelancerReputationSection({
  stats,
  reviews,
  contracts,
  walletAddress,
}: IFreelancerReputationSectionProps) {
  const reputationTabs: readonly TReputationTab[] = [
    ["reviews", "Reviews", reviews.length.toString()],
    ["history", "Work History", contracts.length.toString()],
    ["activity", "Activity", ""],
  ];

  return (
    <div className="space-y-8">
      <section aria-labelledby="freelancer-record-title" className="space-y-3">
        <div className="flex items-center gap-1.5">
          <h2 id="freelancer-record-title" className="text-section-title text-ink">
            Track Record
          </h2>
          <HighrableV2IconNotice
            label="Where these numbers come from"
            tone="neutral"
            message="Every figure comes from a real, paid job on Highrable and is linked to its payment on Stellar."
          />
        </div>
        {stats.disputedContracts > 0 ? (
          <Notice tone="warning">
            {stats.disputedContracts} {stats.disputedContracts === 1 ? "job was" : "jobs were"}{" "}
            disputed.
          </Notice>
        ) : null}
        <StatsPanel stats={stats} />
      </section>

      <section aria-labelledby="freelancer-work-title" className="space-y-3">
        <h2 id="freelancer-work-title" className="sr-only">
          Reviews, work history, and activity
        </h2>
        <div className="rounded-hr-lg border border-line bg-surface p-4 sm:p-5">
          <Tabs defaultValue="reviews" className="gap-5">
            <TabsList
              variant="line"
              className="h-auto w-full justify-start gap-1 overflow-x-auto border-b border-line px-0 pb-0 sm:gap-3"
            >
              {reputationTabs.map(([value, label, count]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="h-auto flex-none rounded-none px-2 py-3 text-center text-label leading-tight whitespace-nowrap text-ink-2 data-[state=active]:font-semibold data-[state=active]:text-accent-text data-[state=active]:after:bg-(--accent-fill) sm:px-3"
                >
                  {label}
                  {count ? (
                    <span className="ml-1.5 font-normal text-ink-3 tabular-nums">{count}</span>
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="reviews">
              <VerifiedReviewsPanel reviews={reviews} />
            </TabsContent>
            <TabsContent value="history">
              <WorkHistoryPanel contracts={contracts} />
            </TabsContent>
            <TabsContent value="activity">
              <ProfessionalActivity walletAddress={walletAddress} />
            </TabsContent>
          </Tabs>
        </div>
      </section>
    </div>
  );
}
