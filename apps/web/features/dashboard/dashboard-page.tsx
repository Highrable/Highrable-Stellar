"use client";

import { WalletRequiredNotice } from "@/core/wallet/components/wallet-required-notice";
import { ProductPageHero } from "@/features/common/components/layout/product-page-hero";
import { AppliedJobsSection } from "@/features/dashboard/components/applied-jobs-section";
import { useDashboardRole } from "@/features/dashboard/hooks/use-dashboard-role";
import { useFreelancerDashboard } from "@/features/dashboard/hooks/use-freelancer-dashboard";
import { formatAmount, formatAsset } from "@/features/dashboard/lib/format";
import {
  DeadlineNotificationsPanel,
  useDeadlineNotifications,
} from "@/features/deadlines/notifications-panel";
import { useAppMode } from "@/features/mode";
import { useRequireOnboarding } from "@/features/onboarding";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { StatsSkeleton } from "@repo/ui/components/highrable/core/skeleton";
import { StatRow } from "@repo/ui/components/highrable/core/stat-row";
import { Button } from "@repo/ui/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/ui/tabs";
import dynamic from "next/dynamic";
import Link from "next/link";
import React from "react";

import type { TAssetAmount, TDashboardMode } from "@/features/dashboard/types";

// Load role-specific and inactive work sections only when they are needed.
const AdminDashboardEntry = dynamic(
  () => import("@/features/admin/admin-dashboard-entry").then((m) => m.AdminDashboardEntry),
  { loading: () => <p role="status">Loading administration…</p> },
);
const OngoingJobsSection = dynamic(
  () =>
    import("@/features/dashboard/components/ongoing-jobs-section").then(
      (m) => m.OngoingJobsSection,
    ),
  { loading: () => <p role="status">Loading work in progress…</p> },
);
const PostedJobsSection = dynamic(
  () =>
    import("@/features/dashboard/components/posted-jobs-section").then((m) => m.PostedJobsSection),
  { loading: () => <p role="status">Loading posted jobs…</p> },
);
const RecentPayoutsList = dynamic(
  () =>
    import("@/features/dashboard/components/recent-payouts-list").then((m) => m.RecentPayoutsList),
  { loading: () => <p role="status">Loading payments…</p> },
);
const RegistryRegistrationCard = dynamic(
  () =>
    import("@/features/dashboard/components/registry-registration-card").then(
      (m) => m.RegistryRegistrationCard,
    ),
  { loading: () => null },
);

const WORK_TABS = [
  ["applied", "Applications"],
  ["progress", "In Progress"],
  ["payments", "Payments"],
] as const;

const DASHBOARD_COPY: Record<
  TDashboardMode,
  { title: string; description: string; action: { href: string; label: string } }
> = {
  client: {
    title: "My Jobs",
    description: "Jobs you posted, who applied, and where each payment stands.",
    action: { href: "/post-job", label: "Post a Job" },
  },
  freelancer: {
    title: "My Work",
    description: "Your earnings, money on hold, and the jobs you are working on.",
    action: { href: "/marketplace", label: "Find Work" },
  },
};

function formatAssetAmountList(rows: TAssetAmount[]): string {
  if (rows.length === 0) return "0";
  return rows.map((r) => `${formatAmount(r.amount)} ${formatAsset(r.asset)}`).join(" + ");
}

function SummarySkeleton() {
  return <StatsSkeleton count={5} />;
}

/** Summarizes wallet-specific escrow activity for the connected freelancer using Convex data. */
export function DashboardPage() {
  const onboardingGuard = useRequireOnboarding();
  const { role, isLoading: isRoleLoading } = useDashboardRole();
  const { mode: selectedMode, isReady: isModeReady } = useAppMode();
  const showFreelancerSections =
    !isRoleLoading && role !== "admin" && isModeReady && selectedMode === "freelancer";
  const { summary, isLoading, isConnected, isTestnet, isFunded } = useFreelancerDashboard(
    showFreelancerSections && !onboardingGuard.isCheckingOnboarding,
  );
  const deadlineNotifications = useDeadlineNotifications();

  const showClientSections = !isRoleLoading && isModeReady && selectedMode === "client";
  const hasDeadlineNotifications =
    Boolean(deadlineNotifications.walletAddress) && deadlineNotifications.rows.length > 0;
  const copy = DASHBOARD_COPY[selectedMode];

  if (!isConnected) {
    return (
      <WalletRequiredNotice
        title="Your Dashboard"
        description="Connect your wallet to see your jobs and payments."
      />
    );
  }

  if (onboardingGuard.isCheckingOnboarding) {
    return (
      <p role="status" className="text-body-sm text-ink-2">
        Checking onboarding…
      </p>
    );
  }

  if (!isRoleLoading && role === "admin") {
    return <AdminDashboardEntry />;
  }

  return (
    <div className="space-y-8">
      <ProductPageHero
        title={copy.title}
        description={copy.description}
        actions={
          <Button asChild className="h-11 rounded-full px-6 font-semibold">
            <Link href={copy.action.href}>{copy.action.label}</Link>
          </Button>
        }
      />

      {!isRoleLoading && role !== "admin" && onboardingGuard.isOnboardingComplete ? (
        <RegistryRegistrationCard />
      ) : null}

      {isTestnet && isFunded === false ? (
        <Notice tone="warning" title="No Test Money Yet">
          Your practice account has no test money yet. You can look around, but you need free test
          XLM before you can make or receive payments.
        </Notice>
      ) : null}

      {!showFreelancerSections && !showClientSections ? (
        <DeadlineNotificationsPanel state={deadlineNotifications} />
      ) : null}

      {showFreelancerSections && isLoading ? <SummarySkeleton /> : null}

      {showFreelancerSections && !isLoading && summary ? (
        <section aria-label="Earnings summary">
          <StatRow
            className="xl:grid-cols-5"
            items={[
              {
                label: "Total Earned",
                value: formatAssetAmountList(summary.totalEarnedByAsset),
                note: "Paid for finished jobs",
              },
              {
                label: "On Hold for You",
                value: formatAssetAmountList(summary.pendingEscrowByAsset),
                note: "Set aside by clients",
              },
              {
                label: "In Progress",
                value: summary.activeJobs.toString(),
                note: "Funded or handed in",
              },
              {
                label: "Awaiting Funding",
                value: summary.awaitingFunding.toString(),
                note: "Picked, not yet funded",
              },
              {
                label: "Finished",
                value: summary.completedJobs.toString(),
                note: "Jobs you were paid for",
              },
            ]}
          />
        </section>
      ) : null}

      {showFreelancerSections ? (
        <div
          className={`grid grid-cols-1 items-start gap-6 ${
            hasDeadlineNotifications ? "lg:grid-cols-[minmax(0,1.7fr)_minmax(18rem,0.9fr)]" : ""
          }`}
        >
          {hasDeadlineNotifications ? (
            <DeadlineNotificationsPanel state={deadlineNotifications} />
          ) : null}
          <section
            aria-label="Your work"
            className="min-w-0 rounded-hr-lg border border-line bg-surface p-4 sm:p-5"
          >
            <Tabs defaultValue="applied" className="gap-5">
              <TabsList
                variant="line"
                className="h-auto w-full justify-start gap-1 border-b border-line px-0 pb-0 sm:gap-3"
              >
                {WORK_TABS.map(([value, label]) => (
                  <TabsTrigger
                    key={value}
                    value={value}
                    className="h-auto min-w-0 flex-1 rounded-none px-1.5 py-3 text-center text-label leading-tight text-ink-2 data-[state=active]:font-semibold data-[state=active]:text-accent-text data-[state=active]:after:bg-(--accent-fill) sm:flex-none sm:px-3"
                  >
                    {label}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="applied" className="min-h-64">
                <AppliedJobsSection />
              </TabsContent>
              <TabsContent value="progress" className="min-h-64">
                <OngoingJobsSection />
              </TabsContent>
              <TabsContent value="payments" className="min-h-64">
                <RecentPayoutsList payouts={summary?.recentPayouts ?? []} />
              </TabsContent>
            </Tabs>
          </section>
        </div>
      ) : null}

      {showClientSections ? (
        <div
          className={`grid grid-cols-1 items-start gap-6 ${
            hasDeadlineNotifications ? "lg:grid-cols-[minmax(18rem,0.9fr)_minmax(0,1.7fr)]" : ""
          }`}
        >
          {hasDeadlineNotifications ? (
            <DeadlineNotificationsPanel state={deadlineNotifications} />
          ) : null}
          <PostedJobsSection />
        </div>
      ) : null}
    </div>
  );
}
