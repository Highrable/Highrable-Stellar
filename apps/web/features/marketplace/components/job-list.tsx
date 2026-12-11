import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { JobCardSkeleton } from "@repo/ui/components/highrable/core/skeleton";
import { Button } from "@repo/ui/components/ui/button";
import { SearchX } from "lucide-react";
import React from "react";

import type { TMarketplaceJobRow } from "@/features/marketplace/types";
import type { TConvexDoc } from "@repo/convex-client";

import { JobCard } from "./job-card";

interface IJobListProps {
  readonly jobs: TMarketplaceJobRow[] | TConvexDoc<"jobs">[] | undefined;
  readonly connectedWallet: string | null;
  readonly onApply: (jobId: string) => void;
  readonly applyingJobId: string | null;
  readonly appliedJobIds: ReadonlySet<string> | undefined;
  /** Shown when filters hide every job. */
  readonly onClearFilters?: () => void;
}

export function JobList({
  jobs,
  connectedWallet,
  onApply,
  applyingJobId,
  appliedJobIds,
  onClearFilters,
}: IJobListProps) {
  if (jobs === undefined) {
    return <JobCardSkeleton count={3} />;
  }

  if (jobs.length === 0) {
    return onClearFilters ? (
      <EmptyState
        icon={SearchX}
        title="No Jobs Match These Filters"
        description="Try a different search, or show all jobs instead of Payment on Hold only."
        action={
          <Button type="button" variant="outline" className="rounded-full" onClick={onClearFilters}>
            Clear Filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={SearchX}
        title="No Open Jobs Yet"
        description="New jobs from clients will be listed here."
      />
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {jobs.map((job) =>
        "job" in job ? (
          <JobCard
            key={job.job._id}
            job={job.job}
            escrow={job.escrow}
            connectedWallet={connectedWallet}
            onApply={onApply}
            isApplying={applyingJobId === job.job._id}
            hasApplied={appliedJobIds?.has(job.job._id) ?? false}
            isCheckingApplicationStatus={!!connectedWallet && appliedJobIds === undefined}
          />
        ) : (
          <JobCard
            key={job._id}
            job={job}
            connectedWallet={connectedWallet}
            onApply={onApply}
            isApplying={applyingJobId === job._id}
            hasApplied={appliedJobIds?.has(job._id) ?? false}
            isCheckingApplicationStatus={!!connectedWallet && appliedJobIds === undefined}
          />
        ),
      )}
    </ul>
  );
}
