"use client";

import {
  LoadMoreButton,
  WorkList,
  WorkListRow,
  WorkListSkeleton,
  WorkMeta,
} from "@/features/common/components/work-list";
import { StatusPill } from "@/features/dashboard/components/status-pill";
import { useClientPostedJobs } from "@/features/dashboard/hooks/use-client-posted-jobs";
import { formatAmount, formatAsset } from "@/features/dashboard/lib/format";
import { DeadlineBadge } from "@/features/deadlines";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { SectionHeading } from "@repo/ui/components/highrable/core/section-heading";
import { Button } from "@repo/ui/components/ui/button";
import { FilePlus2 } from "lucide-react";
import Link from "next/link";
import React from "react";

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString();
}

export function PostedJobsSection() {
  const { items, isInitialLoading, canLoadMore, isLoadingMore, loadMore, nextPageSize } =
    useClientPostedJobs();

  return (
    <section className="min-w-0 space-y-5 rounded-hr-lg border border-line bg-surface p-4 sm:p-5">
      <SectionHeading title="Posted Jobs" />

      {isInitialLoading ? (
        <WorkListSkeleton />
      ) : items.length === 0 ? (
        <EmptyState
          icon={FilePlus2}
          tone="accent"
          title="No Jobs Posted Yet"
          description="Once you post a job, applications and payment progress show up here."
          action={
            <Button asChild className="rounded-full">
              <Link href="/post-job">Post Your First Job</Link>
            </Button>
          }
        />
      ) : (
        <WorkList>
          {items.map((item) => (
            <WorkListRow
              key={item.jobId}
              href={`/marketplace/jobs/${item.jobId}`}
              title={item.title}
              amount={`${formatAmount(item.budget)} ${formatAsset(item.asset)}`}
              status={
                <>
                  <StatusPill label={item.jobStatus} />
                  {item.escrowStatus ? (
                    <>
                      <span className="text-caption text-ink-3">Payment Hold</span>
                      <StatusPill label={item.escrowStatus} />
                    </>
                  ) : null}
                  <DeadlineBadge
                    deadlineAt={item.deadlineAt}
                    submittedAt={item.submittedAt}
                    completedAt={item.completedAt}
                    approvedAt={item.approvedAt}
                    escrowStatus={item.escrowStatus}
                    workStatus={item.jobStatus}
                    compact
                  />
                </>
              }
              meta={
                <>
                  <WorkMeta label="Applicants">{item.applicationCount}</WorkMeta>
                  {item.selectedFreelancerWallet ? (
                    <WorkMeta label="Hired">
                      <span className="font-mono">
                        {shortenWalletAddress(item.selectedFreelancerWallet)}
                      </span>
                    </WorkMeta>
                  ) : null}
                  <WorkMeta label="Posted">{formatDate(item.createdAt)}</WorkMeta>
                </>
              }
            />
          ))}
        </WorkList>
      )}

      <LoadMoreButton
        canLoadMore={canLoadMore}
        isLoadingMore={isLoadingMore}
        onLoadMore={() => loadMore(nextPageSize)}
      />
    </section>
  );
}
