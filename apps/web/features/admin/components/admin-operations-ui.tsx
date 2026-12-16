"use client";

import {
  canClaimAdminDispute,
  getEligibleAdminWallets,
  isDisputeParticipant,
  normalizeAdminWallet,
} from "@/features/admin/lib/assignment-validation";
import { DisputeOnChainStatusBadge, DisputeStatusBadge } from "@/features/disputes";
import { formatDisputeDate, getDisputeReasonLabel } from "@/features/disputes/lib";
import { shortenWalletAddress } from "@/features/marketplace/lib/wallet";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import Link from "next/link";
import React, { type ReactNode } from "react";

import type { IAdminDisputeListItem } from "@/features/admin/types";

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
  return label
    .split("_")
    .map((word) => (word ? `${word[0]?.toUpperCase() ?? ""}${word.slice(1)}` : word))
    .join(" ");
}

function getSortedBreakdownRows(values: Record<string, number>): Array<readonly [string, number]> {
  return Object.entries(values).sort(([left], [right]) => left.localeCompare(right));
}

/** A titled admin card: the shared surface for each block of the dispute detail page. */
export function AdminSection({
  title,
  description,
  action,
  children,
  className,
}: IAdminSectionProps) {
  return (
    <section
      className={cn("grid gap-4 rounded-hr-lg border border-line bg-surface p-5", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl min-w-0">
          <h2 className="m-0 text-card-title text-ink">{title}</h2>
          {description ? <p className="m-0 mt-0.5 text-body-sm text-ink-2">{description}</p> : null}
        </div>
        {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function AdminBreakdownMatrix({ groups }: IAdminBreakdownMatrixProps) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {groups.map((group) => {
        const rows = getSortedBreakdownRows(group.values);
        const total = rows.reduce((sum, [, value]) => sum + value, 0);

        return (
          <section
            key={group.title}
            className="grid content-start gap-3 rounded-hr-lg border border-line bg-surface p-4"
          >
            <div>
              <h3 className="m-0 text-card-title text-ink">{group.title}</h3>
              <p className="m-0 mt-0.5 text-body-sm text-ink-2">{group.description}</p>
            </div>
            {rows.length === 0 ? (
              <p className="m-0 text-body-sm text-ink-3">Nothing recorded yet.</p>
            ) : (
              <dl className="m-0 grid gap-2">
                {rows.map(([label, value]) => (
                  <div key={label} className="grid gap-1">
                    <div className="flex items-baseline justify-between gap-3 text-body-sm">
                      <dt className="min-w-0 text-ink-2">
                        {group.formatLabel?.(label) ?? formatBreakdownLabel(label)}
                      </dt>
                      <dd className="m-0 font-semibold text-ink tabular-nums">{value}</dd>
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-surface-sunken"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-accent-text/60"
                        style={{ width: total > 0 ? `${(value / total) * 100}%` : "0%" }}
                      />
                    </div>
                  </div>
                ))}
              </dl>
            )}
          </section>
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
