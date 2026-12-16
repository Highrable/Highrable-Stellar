/**
 * StatRow: 2–5 key figures in one bordered strip, split by thin dividers.
 * Dashboards (Freelancer, Client) and the admin overview.
 *
 * Label on top, value in tabular figures (amounts with their currency),
 * optional one-line note. A stat with `href` becomes a link (admin: open the
 * filtered list). Wraps to two columns on phones. When every value is zero for
 * a new user, show an EmptyState instead. Replaces StatCard strips.
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export interface IStatItem {
  readonly label: ReactNode;
  readonly value: ReactNode;
  readonly note?: ReactNode;
  readonly href?: string;
}

interface IStatRowProps {
  readonly items: readonly IStatItem[];
  readonly className?: string;
}

export function StatRow({ items, className }: IStatRowProps) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 overflow-hidden rounded-hr-lg border border-line bg-surface sm:grid-cols-[repeat(auto-fit,minmax(140px,1fr))]",
        className,
      )}
    >
      {items.map((item, index) => {
        const body = (
          <dl className="m-0">
            <dt className="text-caption text-ink-2">{item.label}</dt>
            <dd className="m-0 mt-0.5 text-[22px] leading-7 font-bold text-ink tabular-nums">
              {item.value}
            </dd>
            {item.note ? <dd className="m-0 text-caption text-ink-3">{item.note}</dd> : null}
          </dl>
        );
        const cellClasses = cn(
          "block px-5 py-4",
          // Phones: 2 columns with a top rule from the second row and a left rule on the right column.
          "max-sm:[&:nth-child(even)]:border-l max-sm:[&:nth-child(n+3)]:border-t",
          // Wider: one row, divided by left rules.
          "border-line sm:border-l sm:first:border-l-0",
        );
        return item.href ? (
          <a
            key={index}
            href={item.href}
            className={cn(
              cellClasses,
              "text-inherit no-underline hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus",
            )}
          >
            {body}
          </a>
        ) : (
          <div key={index} className={cellClasses}>
            {body}
          </div>
        );
      })}
    </div>
  );
}
