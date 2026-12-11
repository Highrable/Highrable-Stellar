/**
 * CaseHeader: the top of an admin dispute case: which job, how much is at
 * stake, where the case stands and who's handling it. Case number and opened
 * date, the job title as the page heading, a StatusBadge for review status
 * and a second one for the on-chain state when it differs ("Marked on
 * Stellar"), the amount at stake on the right. The bottom bar says who opened
 * it, the assignee, and one action: "Claim Case" when unassigned,
 * "Reassign" for the owner, nothing when it's yours. Admin accent (orange).
 */

import type { TStatusTone } from "../core/status-badge";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { StatusBadge } from "../core/status-badge";

interface ICaseHeaderProps {
  /** "Case D-1042, opened Jan 12" */
  readonly caseLine: ReactNode;
  readonly jobTitle: ReactNode;
  readonly status: { readonly label: string; readonly tone: TStatusTone };
  readonly chainStatus?: { readonly label: string; readonly tone: TStatusTone };
  readonly amount: string;
  readonly asset?: string;
  /** "Opened by the freelancer" */
  readonly openedBy: ReactNode;
  /** Assignee name, or null when no one has it. */
  readonly assignee: ReactNode | null;
  /** Claim Case or Reassign button, or nothing. */
  readonly action?: ReactNode;
  readonly className?: string;
}

export function CaseHeader({
  caseLine,
  jobTitle,
  status,
  chainStatus,
  amount,
  asset = "USDC",
  openedBy,
  assignee,
  action,
  className,
}: ICaseHeaderProps) {
  return (
    <header
      className={cn("grid gap-4 rounded-hr-lg border border-line bg-surface px-6 py-5", className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="text-caption text-ink-3">{caseLine}</div>
          <h1 className="mt-0.5 mb-1.5 text-[22px] leading-7 font-bold text-ink">{jobTitle}</h1>
          <div className="flex flex-wrap gap-2">
            <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
            {chainStatus ? (
              <StatusBadge tone={chainStatus.tone}>{chainStatus.label}</StatusBadge>
            ) : null}
          </div>
        </div>
        <div className="text-right">
          <div className="text-caption text-ink-2">At Stake</div>
          <div className="text-[28px] leading-8 font-bold whitespace-nowrap text-ink tabular-nums">
            {amount} <span className="text-[15px] font-semibold text-ink-2">{asset}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4 text-body-sm text-ink-2">
        <span>{openedBy}</span>
        <span>Assignee: {assignee ?? "none"}</span>
        {action ? <span className="ml-auto">{action}</span> : null}
      </div>
    </header>
  );
}
