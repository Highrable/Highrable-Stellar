"use client";

import {
  LoadMoreButton,
  WorkList,
  WorkListRow,
  WorkListSkeleton,
  WorkMeta,
} from "@/features/common/components/work-list";
import { StatusPill } from "@/features/dashboard/components/status-pill";
import { useFreelancerAppliedJobs } from "@/features/dashboard/hooks/use-freelancer-applied-jobs";
import { formatAmount, formatAsset } from "@/features/dashboard/lib/format";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Button } from "@repo/ui/components/ui/button";
import { Send } from "lucide-react";
import Link from "next/link";
import React from "react";

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString();
}

export function AppliedJobsSection() {
  const { items, isInitialLoading, canLoadMore, isLoadingMore, loadMore, nextPageSize } =
    useFreelancerAppliedJobs();

  if (isInitialLoading) {
    return <WorkListSkeleton />;
  }

  if (items.length === 0) {
    return (
      <EmptyState
        icon={Send}
        tone="accent"
        title="No Applications Yet"
        description="Jobs you apply for will be listed here with their status."
        action={
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/marketplace">Browse Open Jobs</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-3">
      <WorkList>
        {items.map((item) => (
          <WorkListRow
            key={item.applicationId}
            href={`/marketplace/jobs/${item.jobId}`}
            title={item.title}
            subtitle={item.milestoneTitle ? `Milestone: ${item.milestoneTitle}` : undefined}
            amount={`${formatAmount(item.budget)} ${formatAsset(item.asset)}`}
            status={
              <>
                <StatusPill label={item.derivedApplicationStatus} />
                <span className="text-caption text-ink-3">Job</span>
                <StatusPill label={item.jobStatus} />
                {item.escrowStatus ? (
                  <>
                    <span className="text-caption text-ink-3">Payment Hold</span>
                    <StatusPill label={item.escrowStatus} />
                  </>
                ) : null}
              </>
            }
            meta={<WorkMeta label="Applied">{formatDate(item.applicationCreatedAt)}</WorkMeta>}
          >
            {item.proposalPreview ? (
              <p className="mt-2 line-clamp-2 text-body-sm text-ink-2">{item.proposalPreview}</p>
            ) : null}
          </WorkListRow>
        ))}
      </WorkList>
      <LoadMoreButton
        canLoadMore={canLoadMore}
        isLoadingMore={isLoadingMore}
        onLoadMore={() => loadMore(nextPageSize)}
      />
    </div>
  );
}
