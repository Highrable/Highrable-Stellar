"use client";

import { AdminRouteLoadingState } from "@/features/admin/admin-route-fallbacks";
import {
  AdminSessionGate,
  ADMIN_QUERY_KEY,
  useAdminSessionAccess,
} from "@/features/admin/admin-session-gate";
import { AdminMark } from "@/features/admin/components/admin-mark";
import { AdminDisputeQueue } from "@/features/admin/components/admin-operations-ui";
import {
  AdminApiError,
  fetchAdminMembershipManagement,
  fetchAdminDisputes,
  getAdminApiErrorMessage,
  isAdminAccessError,
  isAdminNetworkError,
  shouldRetryAdminRead,
  postAdminAssignDispute,
  postAdminClaimDispute,
} from "@/features/admin/lib/admin-api";
import { invalidateAdminDisputeCaches } from "@/features/admin/lib/admin-query-cache";
import { dedupeAdminWallets } from "@/features/admin/lib/assignment-validation";
import { ProductPageHero } from "@/features/common";
import {
  DISPUTE_ON_CHAIN_STATUS_OPTIONS,
  DISPUTE_STATUS_OPTIONS,
  isDisputeOnChainStatus,
  isDisputeStatus,
  isTerminalDisputeStatus,
} from "@/features/disputes/lib";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { StatRow } from "@repo/ui/components/highrable/core/stat-row";
import { Button } from "@repo/ui/components/ui/button";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/ui/native-select";
import { cn } from "@repo/ui/lib/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Scale } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";

import type { TAdminAssignmentFilter } from "@/features/admin/lib/admin-api";
import type { IAdminDisputesResponse } from "@/features/admin/types";
import type { TDisputeOnChainStatus, TDisputeStatus } from "@/features/disputes/types";

const ADMIN_DISPUTE_LIMIT = 120;
const FILTER_CONTROL = "h-11 w-full rounded-hr-md border-line-strong bg-surface max-sm:text-base";

type TStatusFilter = "" | TDisputeStatus;
type TOnChainFilter = "" | TDisputeOnChainStatus;

interface IFilterOption<TValue extends string> {
  readonly value: TValue;
  readonly label: string;
}

const STATUS_FILTER_OPTIONS = [
  { value: "", label: "All Statuses" },
  ...DISPUTE_STATUS_OPTIONS,
] satisfies readonly IFilterOption<TStatusFilter>[];

const ON_CHAIN_FILTER_OPTIONS = [
  { value: "", label: "All Stellar States" },
  ...DISPUTE_ON_CHAIN_STATUS_OPTIONS,
] satisfies readonly IFilterOption<TOnChainFilter>[];

function isStatusFilter(value: string): value is TStatusFilter {
  return value === "" || isDisputeStatus(value);
}

function isOnChainFilter(value: string): value is TOnChainFilter {
  return value === "" || isDisputeOnChainStatus(value);
}

function AdminDisputesContent() {
  const { verifiedWallet, isOwner, handleProtectedApiError } = useAdminSessionAccess();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<TStatusFilter>("");
  const [onChainFilter, setOnChainFilter] = useState<TOnChainFilter>("");
  const [assignmentFilter, setAssignmentFilter] = useState<TAdminAssignmentFilter>("all");
  const [busyDisputeId, setBusyDisputeId] = useState<string | null>(null);
  const [assignmentError, setAssignmentError] = useState<string | null>(null);
  const [assignmentSuccess, setAssignmentSuccess] = useState<string | null>(null);
  const [assignmentRefreshFailed, setAssignmentRefreshFailed] = useState(false);

  const adminsQuery = useQuery({
    queryKey: [...ADMIN_QUERY_KEY, "admins", verifiedWallet],
    queryFn: ({ signal }) => fetchAdminMembershipManagement({ signal }),
    enabled: isOwner,
    retry: shouldRetryAdminRead,
  });

  const disputeQuery = useQuery<IAdminDisputesResponse, AdminApiError>({
    queryKey: [
      ...ADMIN_QUERY_KEY,
      "disputes",
      verifiedWallet,
      statusFilter,
      onChainFilter,
      assignmentFilter,
    ],
    queryFn: ({ signal }) =>
      fetchAdminDisputes(
        {
          ...(statusFilter ? { status: statusFilter } : {}),
          ...(onChainFilter ? { onChainStatus: onChainFilter } : {}),
          assignmentFilter,
          limit: ADMIN_DISPUTE_LIMIT,
        },
        { signal },
      ),
    retry: shouldRetryAdminRead,
  });

  useEffect(() => {
    if (disputeQuery.error) {
      handleProtectedApiError(disputeQuery.error);
    }
  }, [disputeQuery.error, handleProtectedApiError]);

  useEffect(() => {
    if (adminsQuery.error) {
      handleProtectedApiError(adminsQuery.error);
    }
  }, [adminsQuery.error, handleProtectedApiError]);

  const disputes = disputeQuery.data?.disputes ?? [];
  const activeAdminWallets = adminsQuery.isSuccess
    ? dedupeAdminWallets([
        verifiedWallet,
        ...adminsQuery.data.admins
          .filter((admin) => admin.accessState === "active")
          .map((admin) => admin.wallet),
      ])
    : [];
  const assignmentReady = !isOwner || adminsQuery.isSuccess;
  const runAssignmentAction = async (
    disputeId: string,
    action: () => Promise<void>,
    successMessage: string,
  ): Promise<void> => {
    if (busyDisputeId !== null) {
      return;
    }

    setBusyDisputeId(disputeId);
    setAssignmentError(null);
    setAssignmentSuccess(null);
    setAssignmentRefreshFailed(false);
    let assignmentWriteSucceeded = false;
    try {
      await action();
      assignmentWriteSucceeded = true;
      await invalidateAdminDisputeCaches(queryClient, verifiedWallet, disputeId);
      const refreshed = await disputeQuery.refetch();
      if (refreshed.error) {
        throw refreshed.error;
      }
      setAssignmentSuccess(successMessage);
    } catch (error) {
      handleProtectedApiError(error);
      if (isAdminAccessError(error)) {
        return;
      }

      if (assignmentWriteSucceeded) {
        setAssignmentRefreshFailed(true);
        setAssignmentError(
          "The case assignment was saved, but the queue could not be refreshed. Retry the read; the assignment will not be repeated.",
        );
      } else {
        setAssignmentError(error instanceof Error ? error.message : "Case assignment failed.");
      }
    } finally {
      setBusyDisputeId(null);
    }
  };
  const handleQueueReadRetry = async (): Promise<void> => {
    if (disputeQuery.isFetching) {
      return;
    }

    const refreshed = await disputeQuery.refetch();
    if (refreshed.error) {
      return;
    }

    setAssignmentRefreshFailed(false);
    setAssignmentError(null);
  };
  const filtersAreSet = statusFilter !== "" || onChainFilter !== "" || assignmentFilter !== "all";
  const clearFilters = (): void => {
    setStatusFilter("");
    setOnChainFilter("");
    setAssignmentFilter("all");
  };
  const queueMetrics = useMemo(
    () => [
      {
        label: "Shown",
        value: disputes.length,
        note: `Up to ${ADMIN_DISPUTE_LIMIT} cases`,
      },
      {
        label: "Open",
        value: disputes.filter((dispute) => dispute.status === "open").length,
        note: "Waiting for a first look",
      },
      {
        label: "Mark Failed",
        value: disputes.filter((dispute) => dispute.onChainStatus === "mark_failed").length,
        note: "Need a Stellar retry",
      },
      {
        label: "Resolved",
        value: disputes.filter((dispute) => isTerminalDisputeStatus(dispute.status)).length,
        note: "Closed cases",
      },
    ],
    [disputes],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <ProductPageHero
          meta={<AdminMark />}
          title="Disputes"
          description="Filter cases by review state and open one to review evidence and settle it."
        />
        <div className="shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleQueueReadRetry()}
            disabled={disputeQuery.isFetching}
          >
            <RefreshCw
              className={cn(
                "size-4",
                disputeQuery.isFetching && "animate-spin motion-reduce:animate-none",
              )}
              aria-hidden="true"
            />
            {disputeQuery.isFetching ? "Refreshing..." : "Refresh"}
          </Button>
        </div>
      </div>

      <section aria-label="Filters" className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <QueueFilter id="status-filter" label="Status">
            <NativeSelect
              id="status-filter"
              value={statusFilter}
              onChange={(event) => {
                const nextValue = event.target.value;
                setStatusFilter(isStatusFilter(nextValue) ? nextValue : "");
              }}
              className={FILTER_CONTROL}
            >
              {STATUS_FILTER_OPTIONS.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </QueueFilter>

          <QueueFilter id="assignment-filter" label="Assigned To">
            <NativeSelect
              id="assignment-filter"
              value={assignmentFilter}
              onChange={(event) => {
                const nextValue = event.target.value;
                if (nextValue === "unassigned" || nextValue === "mine" || nextValue === "all") {
                  setAssignmentFilter(nextValue);
                }
              }}
              className={FILTER_CONTROL}
            >
              <NativeSelectOption value="unassigned">Unassigned</NativeSelectOption>
              <NativeSelectOption value="mine">My Cases</NativeSelectOption>
              <NativeSelectOption value="all">All Cases</NativeSelectOption>
            </NativeSelect>
          </QueueFilter>

          <QueueFilter id="on-chain-filter" label="Stellar Status">
            <NativeSelect
              id="on-chain-filter"
              value={onChainFilter}
              onChange={(event) => {
                const nextValue = event.target.value;
                setOnChainFilter(isOnChainFilter(nextValue) ? nextValue : "");
              }}
              className={FILTER_CONTROL}
            >
              {ON_CHAIN_FILTER_OPTIONS.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </QueueFilter>
        </div>
        <p className="text-caption text-ink-2" aria-live="polite">
          {disputeQuery.data
            ? `${disputes.length} ${disputes.length === 1 ? "case" : "cases"} shown.`
            : null}
          {filtersAreSet ? (
            <>
              {" "}
              <button
                type="button"
                onClick={clearFilters}
                className="font-medium text-accent-text underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                Clear Filters
              </button>
            </>
          ) : null}
        </p>
      </section>

      {isOwner && adminsQuery.isPending ? (
        <Notice tone="info" role="status">
          Loading eligible dispute admins. Assignment controls remain disabled until membership is
          verified.
        </Notice>
      ) : null}

      {isOwner && adminsQuery.isError && !isAdminAccessError(adminsQuery.error) ? (
        <Notice
          tone="danger"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void adminsQuery.refetch()}
              disabled={adminsQuery.isFetching}
            >
              {adminsQuery.isFetching ? "Retrying..." : "Retry membership"}
            </Button>
          }
        >
          Could not load eligible dispute admins. Assignment controls remain disabled until the
          membership read succeeds.{" "}
          {adminsQuery.error instanceof AdminApiError
            ? getAdminApiErrorMessage(adminsQuery.error)
            : "Retry the membership read."}
        </Notice>
      ) : null}

      {assignmentError ? (
        <Notice
          tone="danger"
          action={
            assignmentRefreshFailed ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleQueueReadRetry()}
                disabled={disputeQuery.isFetching}
              >
                {disputeQuery.isFetching ? "Retrying..." : "Retry read"}
              </Button>
            ) : undefined
          }
        >
          {assignmentError}
        </Notice>
      ) : null}
      {assignmentSuccess ? <Notice tone="success">{assignmentSuccess}</Notice> : null}

      {disputeQuery.isError && !assignmentRefreshFailed ? (
        <Notice
          tone="danger"
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleQueueReadRetry()}
              disabled={disputeQuery.isFetching}
            >
              Retry
            </Button>
          }
        >
          {disputeQuery.error.status === 400
            ? "The dispute queue request was invalid. Check the selected filters and retry."
            : disputeQuery.error.status === 401
              ? "Admin authentication is required before the dispute queue can be read."
              : disputeQuery.error.status === 403
                ? "Admin access is forbidden for this wallet."
                : isAdminNetworkError(disputeQuery.error)
                  ? "The dispute queue could not be reached. Check your connection and retry."
                  : getAdminApiErrorMessage(disputeQuery.error)}
        </Notice>
      ) : null}

      {!disputeQuery.isError ? (
        <>
          {disputeQuery.data && disputes.length > 0 ? <StatRow items={queueMetrics} /> : null}

          <section aria-labelledby="review-cases-heading" className="grid gap-3">
            <h2 id="review-cases-heading" className="text-section-title text-ink">
              Cases
            </h2>
            {disputeQuery.isPending ? (
              <AdminRouteLoadingState label="disputes" />
            ) : (
              <AdminDisputeQueue
                disputes={disputes}
                actionLabel="Review"
                verifiedWallet={verifiedWallet}
                isOwner={isOwner}
                activeAdminWallets={activeAdminWallets}
                assignmentReady={assignmentReady}
                busyDisputeId={busyDisputeId}
                onClaim={(disputeId) =>
                  void runAssignmentAction(
                    disputeId,
                    () => postAdminClaimDispute(disputeId),
                    "Case claimed.",
                  )
                }
                onAssign={(disputeId, assignedWallet) =>
                  void runAssignmentAction(
                    disputeId,
                    () => postAdminAssignDispute(disputeId, assignedWallet),
                    assignedWallet ? "Case assignment updated." : "Case unassigned.",
                  )
                }
                emptyState={
                  <EmptyState
                    icon={Scale}
                    title={filtersAreSet ? "No Matching Cases" : "No Disputes Yet"}
                    description="No disputes match the selected filters."
                    action={
                      filtersAreSet ? (
                        <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                          Clear Filters
                        </Button>
                      ) : undefined
                    }
                  />
                }
              />
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function QueueFilter({
  id,
  label,
  children,
}: {
  readonly id: string;
  readonly label: string;
  readonly children: React.ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-1.5 [&>div]:w-full">
      <label htmlFor={id} className="text-label text-ink">
        {label}
      </label>
      {children}
    </div>
  );
}

export function AdminDisputesPage() {
  return (
    <AdminSessionGate>
      <AdminDisputesContent />
    </AdminSessionGate>
  );
}
