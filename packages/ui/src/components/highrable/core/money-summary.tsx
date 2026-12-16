/**
 * MoneySummary: what money goes where, ending in one large total. Use before
 * funding, releasing payment and settling a dispute, and in receipts. It is
 * the one place a screen shows a big number.
 *
 * Rows: plain label left, amount and currency code right, tabular figures.
 * Pass a TermHint as the label for terms like USDC or network fee. Show only
 * facts the app knows: if a fee is unknown, say who pays it as the `amount`.
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export interface IMoneyRow {
  readonly label: ReactNode;
  /** Formatted amount ("1,250.00"), or a short sentence when unknown. */
  readonly amount: ReactNode;
  readonly currency?: string;
}

interface IMoneySummaryProps {
  readonly rows: readonly IMoneyRow[];
  readonly total: {
    readonly label?: ReactNode;
    readonly amount: string;
    readonly currency: string;
  };
  readonly className?: string;
}

export function MoneySummary({ rows, total, className }: IMoneySummaryProps) {
  return (
    <dl className={cn("m-0", className)}>
      {rows.map((row, index) => (
        <div
          key={index}
          className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 text-body-sm"
        >
          <dt className="flex-none whitespace-nowrap text-ink-2">{row.label}</dt>
          <dd className="m-0 min-w-0 flex-auto text-right font-semibold [overflow-wrap:anywhere] text-ink tabular-nums">
            {row.amount}
            {row.currency ? ` ${row.currency}` : null}
          </dd>
        </div>
      ))}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pt-3">
        <dt className="font-semibold whitespace-nowrap text-ink">{total.label ?? "Total"}</dt>
        <dd className="m-0 ml-auto text-amount-lg whitespace-nowrap text-ink tabular-nums">
          {total.amount}
          <span className="ml-1 text-[15px] font-semibold tracking-normal text-ink-2">
            {total.currency}
          </span>
        </dd>
      </div>
    </dl>
  );
}
