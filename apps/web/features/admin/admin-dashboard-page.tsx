"use client";

import { AdminSessionGate, useAdminSessionAccess } from "@/features/admin/admin-session-gate";
import { AdminMark } from "@/features/admin/components/admin-mark";
import {
  AdminBreakdownMatrix,
  AdminDisputeQueue,
  type IAdminBreakdownGroup,
} from "@/features/admin/components/admin-operations-ui";
import { fetchAdminMetrics } from "@/features/admin/lib/admin-api";
import { ProductPageHero } from "@/features/common";
import {
  getDisputeOnChainStatusLabel,
  getDisputeStatusLabel,
  isDisputeOnChainStatus,
  isDisputeStatus,
} from "@/features/disputes/lib";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { SectionHeading } from "@repo/ui/components/highrable/core/section-heading";
import { StatsSkeleton } from "@repo/ui/components/highrable/core/skeleton";
import { StatRow, type IStatItem } from "@repo/ui/components/highrable/core/stat-row";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { BarChart3, RefreshCw, Scale } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import type { IAdminDashboardMetrics } from "@/features/admin/types";

export function AdminDashboardContent() {
  const { isOwner } = useAdminSessionAccess();
  const [metrics, setMetrics] = useState<IAdminDashboardMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const next = await fetchAdminMetrics();
      setMetrics(next);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Failed to load admin metrics.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOwner) {
      return;
    }

    void loadMetrics();
  }, [isOwner, loadMetrics]);

  const platformMetrics = useMemo<readonly IStatItem[]>(() => {
    if (!metrics) {
      return [];
    }

    return [
      { label: "Users", value: metrics.users.total, note: "Known wallets" },
      { label: "Jobs", value: metrics.jobs.total, note: "Posted, any status" },
      { label: "Payment Holds", value: metrics.escrows.total, note: "Escrow records" },
      { label: "Disputes", value: metrics.disputes.total, note: "All review cases" },
    ];
  }, [metrics]);

  const lifecycleGroups = useMemo<readonly IAdminBreakdownGroup[]>(() => {
    if (!metrics) {
      return [];
    }

    return [
      {
        title: "Users by Role",
        description: "Client, freelancer and admin wallets.",
        values: metrics.users.byRole,
      },
      {
        title: "Jobs by Status",
        description: "Posted work by its current state.",
        values: metrics.jobs.byStatus,
      },
      {
        title: "Payment Holds by Status",
        description: "Funding, release and dispute state of each hold.",
        values: metrics.escrows.byStatus,
      },
      {
        title: "Disputes by Status",
        description: "Open, waiting and resolved cases.",
        values: metrics.disputes.byStatus,
        formatLabel: (label) =>
          isDisputeStatus(label) ? getDisputeStatusLabel(label) : formatBreakdownLabel(label),
      },
      {
        title: "Disputes by Stellar Status",
        description: "Whether each case is marked on Stellar.",
        values: metrics.disputes.byOnChainStatus,
        formatLabel: (label) =>
          isDisputeOnChainStatus(label)
            ? getDisputeOnChainStatusLabel(label)
            : formatBreakdownLabel(label),
      },
    ];
  }, [metrics]);

  const workHistoryGroups = useMemo<readonly IAdminBreakdownGroup[]>(() => {
    if (!metrics) {
      return [];
    }

    return [
      {
        title: "Work Submissions",
        description: "Submitted work by review state.",
        values: metrics.workSubmissions.byStatus,
      },
      {
        title: "Work Records on Stellar",
        description: "Whether work proofs are recorded on Stellar.",
        values: metrics.workSubmissions.byOnChainStatus,
      },
      {
        title: "Revisions by Status",
        description: "Change requests by state.",
        values: metrics.revisions.byStatus,
      },
      {
        title: "Reminders by Status",
        description: "Deadline reminders by delivery state.",
        values: metrics.deadlineReminders.byStatus,
      },
    ];
  }, [metrics]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <ProductPageHero
          meta={<AdminMark />}
          title="Overview"
          description="Platform totals, lifecycle counts, and the newest dispute cases."
        />
        <div className="shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadMetrics()}
            disabled={isLoading}
          >
            <RefreshCw
              className={cn("size-4", isLoading && "animate-spin motion-reduce:animate-none")}
              aria-hidden="true"
            />
            {isLoading ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      {error ? <Notice tone="danger">{error}</Notice> : null}

      {!metrics ? (
        isLoading ? (
          <div role="status" aria-label="Loading admin metrics...">
            <StatsSkeleton count={4} />
          </div>
        ) : (
          <EmptyState
            icon={BarChart3}
            title="No Numbers Yet"
            description="No metrics available yet."
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => void loadMetrics()}>
                Refresh
              </Button>
            }
          />
        )
      ) : (
        <div className="space-y-8">
          <section aria-labelledby="platform-totals" className="grid gap-3">
            <SectionHeading id="platform-totals" title="Platform Totals" />
            <StatRow items={platformMetrics} />
            {metrics.isTruncated ? (
              <Notice tone="warning" role="note">
                These numbers come from a capped sample, so the real totals may be higher.
              </Notice>
            ) : null}
          </section>

          <section aria-labelledby="recent-disputes" className="grid gap-3">
            <SectionHeading
              id="recent-disputes"
              title="Recent Disputes"
              action={
                <Button asChild variant="outline" size="sm">
                  <Link href="/admin/disputes">All Disputes</Link>
                </Button>
              }
            />
            <AdminDisputeQueue
              disputes={metrics.recentDisputes}
              actionLabel="Open Detail"
              compact
              emptyState={
                <EmptyState icon={Scale} title="No Disputes" description="No disputes found." />
              }
            />
          </section>

          <section aria-labelledby="lifecycle" className="grid gap-3">
            <SectionHeading
              id="lifecycle"
              title="Lifecycle Breakdown"
              description="How users, jobs, payment holds and disputes are spread across states."
            />
            <AdminBreakdownMatrix groups={lifecycleGroups} />
          </section>

          <section aria-labelledby="work-deadlines" className="grid gap-3">
            <SectionHeading id="work-deadlines" title="Work Submissions and Deadlines" />
            <StatRow
              items={[
                {
                  label: "Work Submissions",
                  value: metrics.workSubmissions.total,
                  note: "Sent for review",
                },
                { label: "Revisions", value: metrics.revisions.total, note: "Change requests" },
                {
                  label: "Reminders",
                  value: metrics.deadlineReminders.total,
                  note: "Queued or sent",
                },
                {
                  label: "Overdue",
                  value: metrics.deadlineReminders.overdueCount,
                  note: "Past the deadline",
                },
              ]}
            />
            <AdminBreakdownMatrix groups={workHistoryGroups} />
          </section>
        </div>
      )}
    </div>
  );
}

export function AdminDashboardPage() {
  return (
    <AdminSessionGate requiredCapability="owner">
      <AdminDashboardContent />
    </AdminSessionGate>
  );
}

function formatBreakdownLabel(label: string): string {
  return label
    .split("_")
    .map((word) => (word ? `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}` : word))
    .join(" ");
}
