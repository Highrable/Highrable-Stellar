/**
 * AccountReview: reviewing a user account, for when that admin feature is
 * added. Header: Avatar, name, joined date and modes, wallet tile. A StatRow
 * of jobs, payments and reports (reports link to the filtered list).
 * Actions: "Mark as Reviewed" (outline) and "Restrict Account" (danger).
 * Restricting must open a danger ConfirmDialog in the parent that says
 * exactly what the person can no longer do and asks for a reason.
 */

import type { IStatItem } from "../core/stat-row";
import type { ReactNode } from "react";

import { Button } from "../../ui/button";
import { AddressTile } from "../core/address-tile";
import { Card } from "../core/card";
import { StatRow } from "../core/stat-row";
import { Avatar } from "../social/avatar";

interface IAccountReviewProps {
  readonly name: string;
  readonly avatarUrl?: string | null;
  /** "Joined Nov 4, Freelancer and Client" */
  readonly line: ReactNode;
  readonly wallet: string;
  readonly stats: readonly IStatItem[];
  readonly onMarkReviewed?: () => void;
  readonly onRestrict?: () => void;
  readonly className?: string;
}

export function AccountReview({
  name,
  avatarUrl,
  line,
  wallet,
  stats,
  onMarkReviewed,
  onRestrict,
  className,
}: IAccountReviewProps) {
  return (
    <Card
      className={className}
      footer={
        onMarkReviewed || onRestrict ? (
          <>
            {onMarkReviewed ? (
              <Button variant="outline" onClick={onMarkReviewed}>
                Mark as Reviewed
              </Button>
            ) : null}
            {onRestrict ? (
              <Button variant="danger" onClick={onRestrict}>
                Restrict Account
              </Button>
            ) : null}
          </>
        ) : undefined
      }
    >
      <div className="flex items-center gap-3">
        <Avatar name={name} src={avatarUrl} size="lg" />
        <div className="min-w-0">
          <h2 className="m-0 text-card-title text-ink">{name}</h2>
          <p className="m-0 text-body-sm text-ink-2">{line}</p>
          <AddressTile
            value={wallet}
            variant="plain"
            copyLabel="Copy wallet address"
            className="mt-1.5"
          />
        </div>
      </div>
      <StatRow items={stats} className="mt-4" />
    </Card>
  );
}
