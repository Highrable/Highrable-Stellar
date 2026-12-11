"use client";

import { ClientTrustStatsCards } from "@/features/client-profile/components/client-trust-stats-cards";
import { ClientWorkBreakdown } from "@/features/client-profile/components/client-work-breakdown";
import { RecentClientJobsSection } from "@/features/client-profile/components/recent-client-jobs-section";
import { RecentCompletedPaymentsSection } from "@/features/client-profile/components/recent-completed-payments-section";
import { RecentFundedEscrowsSection } from "@/features/client-profile/components/recent-funded-escrows-section";
import { ReportedJobsSummaryCard } from "@/features/client-profile/components/reported-jobs-summary-card";
import { HighrableV2IconNotice } from "@repo/ui/components/highrable/v2-marketing";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";

import type {
  TClientEscrowActivity,
  TClientRecentJob,
  TClientTrustStats,
  TReportedJobsSummary,
} from "@/features/client-profile/types";

interface IClientTrustActivitySectionProps {
  readonly stats: TClientTrustStats;
  readonly recentJobs: readonly TClientRecentJob[];
  readonly recentFundedEscrows: readonly TClientEscrowActivity[];
  readonly recentCompletedPayments: readonly TClientEscrowActivity[];
  readonly reportedJobsSummary?: TReportedJobsSummary;
}

type TClientTrustTabValue = "jobs" | "funded" | "payments";

export function ClientTrustActivitySection(props: IClientTrustActivitySectionProps) {
  const { stats, recentJobs, recentFundedEscrows, recentCompletedPayments, reportedJobsSummary } =
    props;
  const activityTabs: readonly (readonly [TClientTrustTabValue, string, number])[] = [
    ["jobs", "Posted Jobs", recentJobs.length],
    ["funded", "Funded", recentFundedEscrows.length],
    ["payments", "Payments Released", recentCompletedPayments.length],
  ];

  return (
    <div className="space-y-8">
      <section aria-labelledby="client-history-title" className="space-y-3">
        <div className="flex items-center gap-1.5">
          <h2 id="client-history-title" className="text-section-title text-ink">
            Payment History
          </h2>
          <HighrableV2IconNotice
            label="Where these numbers come from"
            tone="neutral"
            message="Counted from this client's Highrable payment holds on Stellar. Each new job still needs its own payment hold before work starts."
          />
        </div>
        {reportedJobsSummary ? <ReportedJobsSummaryCard summary={reportedJobsSummary} /> : null}
        <ClientTrustStatsCards stats={stats} />
        <ClientWorkBreakdown stats={stats} />
      </section>

      <section aria-labelledby="client-activity-title" className="space-y-3">
        <h2 id="client-activity-title" className="text-section-title text-ink">
          Recent Activity
        </h2>
        <div className="rounded-hr-lg border border-line bg-surface p-4 sm:p-5">
          <Tabs defaultValue="jobs" className="gap-5">
            <TabsList
              variant="line"
              className="h-auto w-full justify-start gap-1 overflow-x-auto border-b border-line px-0 pb-0 sm:gap-3"
            >
              {activityTabs.map(([value, label, count]) => (
                <TabsTrigger
                  key={value}
                  value={value}
                  className="h-auto flex-none rounded-none px-2 py-3 text-center text-label leading-tight whitespace-nowrap text-ink-2 data-[state=active]:font-semibold data-[state=active]:text-accent-text data-[state=active]:after:bg-(--accent-fill) sm:px-3"
                >
                  {label}
                  <span className="ml-1.5 font-normal text-ink-3 tabular-nums">{count}</span>
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="jobs">
              <RecentClientJobsSection jobs={recentJobs} />
            </TabsContent>
            <TabsContent value="funded">
              <RecentFundedEscrowsSection escrows={recentFundedEscrows} />
            </TabsContent>
            <TabsContent value="payments">
              <RecentCompletedPaymentsSection payments={recentCompletedPayments} />
            </TabsContent>
          </Tabs>
        </div>
      </section>
    </div>
  );
}
