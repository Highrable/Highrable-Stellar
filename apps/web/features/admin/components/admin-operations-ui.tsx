"use client";

import {
  canClaimAdminDispute,
  getEligibleAdminWallets,
  isDisputeParticipant,
  normalizeAdminWallet,
} from "@/features/admin/lib/assignment-validation";
import { StatCard } from "@/features/common";
import { DisputeOnChainStatusBadge, DisputeStatusBadge } from "@/features/disputes";
import { formatDisputeDate, getDisputeReasonLabel } from "@/features/disputes/lib";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import Link from "next/link";
import React, { type ReactNode } from "react";

import type { IAdminDisputeListItem } from "@/features/admin/types";

export interface IAdminMetricItem {
  readonly label: string;
  readonly value: number | string;
  readonly description?: ReactNode;
}

export interface IAdminBreakdownGroup {
  readonly title: string;
  readonly description: string;
  readonly values: Record<string, number>;
  readonly formatLabel?: (label: string) => string;
}

interface IAdminSectionProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

interface IAdminMetricRailProps {
  readonly items: readonly IAdminMetricItem[];
}

interface IAdminBreakdownMatrixProps {
  readonly groups: readonly IAdminBreakdownGroup[];
}

interface IAdminDisputeQueueProps {
  readonly disputes: readonly IAdminDisputeListItem[];
  readonly emptyState: ReactNode;
  readonly actionLabel: string;
  readonly compact?: boolean;
  readonly verifiedWallet?: string;
  readonly isOwner?: boolean;
  readonly activeAdminWallets?: readonly string[];
  readonly assignmentReady?: boolean;
  readonly busyDisputeId?: string | null;
  readonly onClaim?: (disputeId: string) => void;
  readonly onAssign?: (disputeId: string, assignedAdminWallet: string | null) => void;
}

function formatBreakdownLabel(label: string): string {
  return label.replaceAll("_", " ");
}

function getSortedBreakdownRows(values: Record<string, number>): Array<readonly [string, number]> {
  return Object.entries(values).sort(([left], [right]) => left.localeCompare(right));
}

/** @deprecated Use `Card` from `@repo/ui/components/highrable/core/card` instead (pages switch in Step 5). */
export function AdminSection({
  title,
  description,
  action,
  children,
  className,
}: IAdminSectionProps) {
  return (
    <section className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-3xl">
          <h2 className="hr-text-primary text-base font-semibold">{title}</h2>
          {description ? (
            <p className="hr-text-secondary mt-0.5 text-sm leading-relaxed">{description}</p>
          ) : null}
        </div>
        {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function AdminMetricRail({ items }: IAdminMetricRailProps) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border lg:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="bg-card p-4">
          <StatCard label={item.label} value={item.value} description={item.description} />
        </div>
      ))}
    </div>
  );
}

export function AdminBreakdownMatrix({ groups }: IAdminBreakdownMatrixProps) {
  return (
    <div className="divide-y overflow-hidden rounded-lg border">
      {groups.map((group) => {
        const rows = getSortedBreakdownRows(group.values);

        return (
          <div
            key={group.title}
            className="grid gap-4 p-4 lg:grid-cols-[minmax(180px,0.45fr)_minmax(0,1fr)] lg:items-start"
          >
            <div>
              <h3 className="hr-text-primary text-sm font-medium">{group.title}</h3>
              <p className="hr-text-muted mt-0.5 text-xs leading-relaxed">{group.description}</p>
            </div>
            <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-3">
                  <dt className="hr-text-secondary text-sm capitalize">
                    {group.formatLabel?.(label) ?? formatBreakdownLabel(label)}
                  </dt>
                  <dd className="hr-text-primary hr-num text-sm font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}

export function AdminDisputeQueue({
  disputes,
  emptyState,
  actionLabel,
  compact = false,
  verifiedWallet,
  isOwner = false,
  activeAdminWallets = [],
  assignmentReady = true,
  busyDisputeId,
  onClaim,
  onAssign,
}: IAdminDisputeQueueProps) {
  if (disputes.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <ul className="m-0 grid list-none gap-3 p-0">
      {disputes.map((dispute) => {
        const normalizedAssignedWallet = normalizeAdminWallet(dispute.assignedAdminWallet);
        const eligibleAdminWallets = getEligibleAdminWallets(dispute, activeAdminWallets);
        const isParticipant = isDisputeParticipant(dispute, verifiedWallet);
        const canAssign = isOwner && Boolean(onAssign) && assignmentReady && !isParticipant;
        const assignedWalletIsUnavailable =
          Boolean(normalizedAssignedWallet) &&
          !eligibleAdminWallets.includes(normalizedAssignedWallet);
        const canClaim = Boolean(onClaim) && canClaimAdminDispute(dispute, verifiedWallet ?? "");
        const isBusy = busyDisputeId === dispute.disputeId;
        const href = `/admin/disputes/${encodeURIComponent(dispute.disputeId)}`;

        return (
          <li
            key={dispute.disputeId}
            className="grid gap-4 rounded-hr-lg border border-line bg-surface p-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center"
          >
            <div className="grid min-w-0 gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <DisputeStatusBadge status={dispute.status} />
                <DisputeOnChainStatusBadge status={dispute.onChainStatus} />
              </div>
              <h3 className="m-0 text-card-title text-ink">
                <Link
                  href={href}
                  className="text-ink underline-offset-3 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                >
                  {dispute.title}
                </Link>
              </h3>
              <dl className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-body-sm">
                <div className="flex gap-1.5 whitespace-nowrap">
                  <dt className="text-ink-3">Case</dt>
                  <dd className="m-0 font-mono text-ink-2">{dispute.disputeNumber}</dd>
                </div>
                <div className="flex gap-1.5 whitespace-nowrap">
                  <dt className="text-ink-3">Reason</dt>
                  <dd className="m-0 text-ink-2">
                    {getDisputeReasonLabel(dispute.reasonCategory)}
                  </dd>
                </div>
                {!compact ? (
                  <div className="flex gap-1.5 whitespace-nowrap">
                    <dt className="text-ink-3">Opened</dt>
                    <dd className="m-0 text-ink-2">{formatDisputeDate(dispute.openedAt)}</dd>
                  </div>
                ) : null}
                <div className="flex gap-1.5 whitespace-nowrap">
                  <dt className="text-ink-3">Updated</dt>
                  <dd className="m-0 text-ink-2">{formatDisputeDate(dispute.updatedAt)}</dd>
                </div>
                <div className="flex gap-1.5 whitespace-nowrap">
                  <dt className="text-ink-3">Assigned</dt>
                  <dd className="m-0 text-ink-2">
                    {!normalizedAssignedWallet ? (
                      "Nobody yet"
                    ) : normalizedAssignedWallet === normalizeAdminWallet(verifiedWallet) ? (
                      "You"
                    ) : (
                      <span className="font-mono" title={dispute.assignedAdminWallet}>
                        {shortenWalletAddress(dispute.assignedAdminWallet)}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="flex min-w-0 flex-wrap items-center gap-2 lg:justify-end">
              {isOwner && onAssign ? (
                <select
                  aria-label={`Assign ${dispute.disputeNumber}`}
                  className="h-9 w-full min-w-0 rounded-hr-md border border-line-strong bg-surface px-2 text-body-sm text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus disabled:opacity-60 max-sm:text-base sm:w-48"
                  value={normalizedAssignedWallet}
                  disabled={isBusy || !canAssign}
                  onChange={(event) => onAssign(dispute.disputeId, event.target.value || null)}
                >
                  <option value="">Unassigned</option>
                  {assignedWalletIsUnavailable ? (
                    <option value={normalizedAssignedWallet} disabled>
                      Unavailable: {shortenWalletAddress(normalizedAssignedWallet)}
                    </option>
                  ) : null}
                  {eligibleAdminWallets.map((wallet) => (
                    <option key={wallet} value={wallet}>
                      {wallet === normalizeAdminWallet(verifiedWallet)
                        ? "Owner (you)"
                        : shortenWalletAddress(wallet)}
                    </option>
                  ))}
                </select>
              ) : null}
              {canClaim ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => onClaim?.(dispute.disputeId)}
                >
                  {isBusy ? "Claiming..." : "Claim"}
                </Button>
              ) : null}
              <Button asChild size="sm">
                <Link href={href}>{actionLabel}</Link>
              </Button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
