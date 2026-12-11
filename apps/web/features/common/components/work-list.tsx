import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import Link from "next/link";
import React from "react";

import type { ReactNode } from "react";

/** List of separate clickable containers. */
export function WorkList({ children }: { readonly children: ReactNode }) {
  return <ul className="flex flex-col gap-3">{children}</ul>;
}

interface IWorkListRowProps {
  readonly href: string;
  readonly title: string;
  readonly subtitle?: ReactNode;
  /** Status markers shown next to the title. */
  readonly status?: ReactNode;
  /** Secondary facts (dates, counterparty) shown on one wrapping line. */
  readonly meta?: ReactNode;
  readonly amount: ReactNode;
  readonly amountLabel?: string;
  /** Extra content under the row, such as a review. */
  readonly children?: ReactNode;
}

export function WorkListRow({
  href,
  title,
  subtitle,
  status,
  meta,
  amount,
  amountLabel = "Budget",
  children,
}: IWorkListRowProps) {
  return (
    <li className="rounded-hr-lg border border-line bg-surface px-4 py-4 transition-colors hover:border-line-strong sm:px-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            href={href}
            className="block truncate text-body font-semibold text-ink hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          >
            {title}
          </Link>
          {subtitle ? <p className="truncate text-caption text-ink-3">{subtitle}</p> : null}
          {status ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1">{status}</div>
          ) : null}
          {meta ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-ink-2">
              {meta}
            </div>
          ) : null}
        </div>
        <div className="flex shrink-0 items-baseline gap-1.5 sm:block sm:text-right">
          <p className="text-body-sm font-semibold text-ink tabular-nums">{amount}</p>
          <p className="text-caption text-ink-3">{amountLabel}</p>
        </div>
      </div>
      {children}
    </li>
  );
}

/** Label/value pair for the meta line of a row. */
export function WorkMeta({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="text-ink-3">{label}</span>
      <span className="text-ink">{children}</span>
    </span>
  );
}

export function WorkListSkeleton({ rows = 3 }: { readonly rows?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex justify-between gap-4 rounded-hr-lg border border-line bg-surface px-5 py-4"
        >
          <div className="w-2/3 space-y-2">
            <div className="h-3.5 w-1/2 animate-pulse rounded bg-surface-sunken" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-surface-sunken" />
          </div>
          <div className="h-3.5 w-16 animate-pulse rounded bg-surface-sunken" />
        </div>
      ))}
    </div>
  );
}

interface ILoadMoreProps {
  readonly canLoadMore: boolean;
  readonly isLoadingMore: boolean;
  readonly onLoadMore: () => void;
  readonly className?: string;
}

export function LoadMoreButton({
  canLoadMore,
  isLoadingMore,
  onLoadMore,
  className,
}: ILoadMoreProps) {
  if (!canLoadMore && !isLoadingMore) return null;

  return (
    <div className={cn("flex justify-center", className)}>
      <Button
        variant="ghost"
        onClick={onLoadMore}
        disabled={!canLoadMore || isLoadingMore}
        className="h-8 px-3 text-sm"
      >
        {isLoadingMore ? "Loading…" : "Load More"}
      </Button>
    </div>
  );
}
