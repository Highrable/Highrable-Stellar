"use client";

import { useHighrableWalletIdentity } from "@/core/wallet/hooks/use-highrable-wallet-identity";
import { ProductPageHero, showWarningToast } from "@/features/common";
import { toApplyErrorMessage } from "@/features/marketplace/components/apply-to-job-form";
import {
  compareJobsBySafetyThenNewest,
  getApplicationTrustSafetyNoticeType,
  getJobSafetySortRank,
  getJobSafetyStatus,
} from "@/features/marketplace/lib/job-safety";
import { isSameWallet } from "@/features/marketplace/lib/wallet";
import { useAppMode } from "@/features/mode";
import { api } from "@repo/convex-client";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Button } from "@repo/ui/components/ui/button";
import { Input as AppInput } from "@repo/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { useMutation, useQuery } from "convex/react";
import { Search } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import React from "react";

import type { TMarketplaceJobRow } from "@/features/marketplace/types";

import { JobList } from "./components/job-list";

const CreateJobForm = dynamic(
  () => import("./components/create-job-form").then((module) => module.CreateJobForm),
  { loading: () => <p role="status">Loading the job form…</p> },
);
const JobApplicationDialog = dynamic(
  () => import("./components/job-application-dialog").then((module) => module.JobApplicationDialog),
  { loading: () => <p role="status">Loading the application form…</p> },
);

type TMarketplaceFilter = "all" | "verified_funded";
type TMarketplaceSortOption = "safest" | "budget_high" | "budget_low";

const SORT_OPTIONS = [
  { value: "safest", label: "Safest First" },
  { value: "budget_high", label: "Highest Budget" },
  { value: "budget_low", label: "Lowest Budget" },
] as const;

const MARKETPLACE_SORTERS: Record<
  TMarketplaceSortOption,
  (left: TMarketplaceJobRow, right: TMarketplaceJobRow) => number
> = {
  safest: compareJobsBySafetyThenNewest,
  budget_high: (left, right) =>
    compareSafetyRankOnly(left, right) ||
    (right.job.totalBudget ?? right.job.budget) - (left.job.totalBudget ?? left.job.budget),
  budget_low: (left, right) =>
    compareSafetyRankOnly(left, right) ||
    (left.job.totalBudget ?? left.job.budget) - (right.job.totalBudget ?? right.job.budget),
};

function compareSafetyRankOnly(left: TMarketplaceJobRow, right: TMarketplaceJobRow): number {
  return (
    getJobSafetySortRank(getJobSafetyStatus(left).status) -
    getJobSafetySortRank(getJobSafetyStatus(right).status)
  );
}

export function MarketplacePage() {
  const router = useRouter();
  const { mode } = useAppMode();
  const walletIdentity = useHighrableWalletIdentity();
  const marketplaceRows = useQuery(api.jobs.listMarketplaceJobs, {});
  const appliedJobIds = useQuery(
    api.applications.listAppliedJobIdsByFreelancer,
    walletIdentity.walletAddress ? { freelancerWallet: walletIdentity.walletAddress } : "skip",
  );
  const applyToJob = useMutation(api.applications.applyToJob);
  const [applyingJobId, setApplyingJobId] = useState<string | null>(null);
  const [selectedJobForApplyId, setSelectedJobForApplyId] = useState<string | null>(null);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [filter, setFilter] = useState<TMarketplaceFilter>("all");
  const [sortBy, setSortBy] = useState<TMarketplaceSortOption>("safest");
  const [searchTerm, setSearchTerm] = useState("");
  const [isCreateJobOpen, setIsCreateJobOpen] = useState(false);
  const searchInputId = "marketplace-search-input";
  const hasActiveFilters = filter !== "all" || searchTerm.trim().length > 0;
  const clearFilters = () => {
    setFilter("all");
    setSearchTerm("");
  };

  const visibleRows = useMemo(() => {
    if (!marketplaceRows) {
      return [];
    }

    const normalizedSearch = searchTerm.trim().toLowerCase();

    return marketplaceRows
      .filter((row) => {
        const { job } = row;
        const safetyStatus = getJobSafetyStatus(row);
        if (filter === "verified_funded" && safetyStatus.status !== "verified_funded") {
          return false;
        }

        if (!normalizedSearch) {
          return true;
        }

        return (
          job.title.toLowerCase().includes(normalizedSearch) ||
          job.description.toLowerCase().includes(normalizedSearch) ||
          job.asset.toLowerCase().includes(normalizedSearch) ||
          job.clientWallet.toLowerCase().includes(normalizedSearch)
        );
      })
      .sort(MARKETPLACE_SORTERS[sortBy]);
  }, [marketplaceRows, searchTerm, sortBy, filter]);

  const appliedJobIdSet = useMemo(() => {
    if (!walletIdentity.walletAddress) {
      return new Set<string>();
    }

    return appliedJobIds ? new Set<string>(appliedJobIds) : undefined;
  }, [appliedJobIds, walletIdentity.walletAddress]);

  const selectedRowForApply =
    marketplaceRows?.find((row) => row.job._id === selectedJobForApplyId) ?? null;
  const selectedJobForApply = selectedRowForApply?.job ?? null;

  const openApplyDialogFromList = (jobId: string) => {
    if (!walletIdentity.walletAddress || !marketplaceRows) {
      return;
    }

    const selectedJob = marketplaceRows.find((row) => row.job._id === jobId)?.job;
    if (!selectedJob) {
      return;
    }

    if (isSameWallet(selectedJob.clientWallet, walletIdentity.walletAddress)) {
      showWarningToast("Client cannot apply to their own job.");
      return;
    }

    if (appliedJobIdSet?.has(jobId)) {
      showWarningToast("You already applied to this job.");
      return;
    }

    setApplyError(null);
    setSelectedJobForApplyId(jobId);
  };

  const handleApplyFromList = async (proposal: string, showcasedWorkEscrowId: string | null) => {
    if (!walletIdentity.walletAddress || !selectedJobForApply) {
      return false;
    }

    setApplyingJobId(selectedJobForApply._id);
    setApplyError(null);

    try {
      await applyToJob({
        jobId: selectedJobForApply._id,
        freelancerWallet: walletIdentity.walletAddress,
        ...(walletIdentity.walletType ? { walletType: walletIdentity.walletType } : {}),
        ...(showcasedWorkEscrowId ? { showcasedWorkEscrowId } : {}),
        proposal,
      });
      // The window stays open and shows "Proposal Sent".
      return true;
    } catch (error) {
      setApplyError(toApplyErrorMessage(error));
      return false;
    } finally {
      setApplyingJobId(null);
    }
  };

  return (
    <div className="space-y-6">
      <ProductPageHero
        title={mode === "client" ? "Jobs" : "Find Work"}
        description={
          mode === "client"
            ? "Post work, review applicants, and set the payment aside once you have chosen someone."
            : "Open jobs from clients on Highrable. Jobs with the payment already on hold are listed first."
        }
        actions={
          <>
            <Button asChild variant="outline" className="h-11 rounded-full px-6 font-semibold">
              <Link href="/marketplace/services">Browse Services</Link>
            </Button>
            {mode === "client" ? (
              <Button
                type="button"
                className="h-11 rounded-full px-6 font-semibold"
                onClick={() => setIsCreateJobOpen((open) => !open)}
              >
                {isCreateJobOpen ? "Close Job Form" : "Post a Job"}
              </Button>
            ) : null}
          </>
        }
      />

      {mode === "client" && isCreateJobOpen ? (
        <CreateJobForm
          onCreated={(createdJobId) => router.push(`/marketplace/jobs/${createdJobId}`)}
        />
      ) : null}

      <section
        aria-labelledby="open-jobs-title"
        className="space-y-5 rounded-hr-lg border border-line bg-surface p-4 sm:p-6"
      >
        <div>
          <h2 id="open-jobs-title" className="text-section-title text-ink">
            Open Jobs
          </h2>
          <p className="mt-1 text-body-sm text-ink-2">
            Search by brief, asset, or client wallet, then compare payment safety before opening a
            proposal.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor={searchInputId} className="relative w-full sm:max-w-md">
            <span className="sr-only">Search jobs</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-3"
              aria-hidden="true"
            />
            <AppInput
              id={searchInputId}
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search title, description, currency or wallet"
              className="h-10 w-full bg-surface pr-3 pl-9"
            />
          </label>

          <Select
            value={sortBy}
            onValueChange={(value: TMarketplaceSortOption) => setSortBy(value)}
          >
            <SelectTrigger className="h-10 w-full bg-surface sm:w-44" aria-label="Sort jobs">
              <SelectValue placeholder="Sort" />
            </SelectTrigger>
            <SelectContent>
              {SORT_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <div
            role="radiogroup"
            aria-label="Filter jobs"
            className="flex items-center gap-1 rounded-full border border-line bg-surface-sunken p-1 sm:ml-auto"
          >
            {(["all", "verified_funded"] as TMarketplaceFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={filter === f}
                onClick={() => setFilter(f)}
                className={`flex-1 rounded-full px-4 py-1.5 text-label whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus sm:flex-none ${
                  filter === f
                    ? "bg-accent-fill font-semibold text-accent-on"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                {f === "all" ? "All Jobs" : "Payment on Hold"}
              </button>
            ))}
          </div>
        </div>

        {applyError ? <Notice tone="danger">{applyError}</Notice> : null}

        {marketplaceRows !== undefined ? (
          <div className="flex min-h-8 flex-wrap items-center gap-2">
            <p className="text-body-sm text-ink-2">
              {visibleRows.length} {visibleRows.length === 1 ? "job" : "jobs"}
            </p>
            {hasActiveFilters ? (
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : null}
          </div>
        ) : null}

        <JobList
          jobs={marketplaceRows === undefined ? undefined : visibleRows}
          connectedWallet={walletIdentity.walletAddress}
          onApply={openApplyDialogFromList}
          applyingJobId={applyingJobId}
          appliedJobIds={appliedJobIdSet}
          {...(hasActiveFilters ? { onClearFilters: clearFilters } : {})}
        />
      </section>

      {selectedRowForApply ? (
        <JobApplicationDialog
          key={selectedRowForApply.job._id}
          isOpen
          isSubmitting={!!applyingJobId}
          jobTitle={selectedRowForApply.job.title}
          budget={selectedRowForApply.job.totalBudget ?? selectedRowForApply.job.budget}
          asset={selectedRowForApply.job.asset}
          deadlineAt={selectedRowForApply.job.deadlineAt}
          trustSafetyNoticeType={getApplicationTrustSafetyNoticeType(
            getJobSafetyStatus(selectedRowForApply).status,
          )}
          errorMessage={applyError}
          onOpenChange={(isOpen) => {
            if (!isOpen) {
              setSelectedJobForApplyId(null);
              setApplyError(null);
            }
          }}
          onSubmit={handleApplyFromList}
        />
      ) : null}
    </div>
  );
}
