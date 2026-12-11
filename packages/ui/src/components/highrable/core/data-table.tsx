/**
 * DataTable: a plain table for lists of records (admin dispute queue, admin
 * members, payment history). Built for scanning.
 *
 * Header row on `surface-sunken`, rows divided by `line`. Set `align: "end"`
 * on number and amount columns (tabular figures). Name the record in the first
 * column and link to it; put status in a StatusBadge and addresses in an
 * AddressTile. Row actions are small ghost or outline buttons in the last
 * column. Scrolls sideways inside its border on phones. Pass `empty` (an
 * EmptyState) for no rows.
 */

import type { Key, ReactNode } from "react";

import { cn } from "../../../lib/utils";

export interface IDataTableColumn<TRow> {
  readonly id: string;
  readonly header: ReactNode;
  readonly cell: (row: TRow) => ReactNode;
  readonly align?: "start" | "end";
  /** Hide the header text visually (e.g. an actions column). */
  readonly srOnlyHeader?: boolean;
  readonly className?: string;
}

interface IDataTableProps<TRow> {
  readonly columns: readonly IDataTableColumn<TRow>[];
  readonly rows: readonly TRow[];
  readonly rowKey: (row: TRow) => Key;
  /** Accessible caption describing the table ("Open disputes"). */
  readonly caption: string;
  readonly empty?: ReactNode;
  readonly className?: string;
}

export function DataTable<TRow>({
  columns,
  rows,
  rowKey,
  caption,
  empty,
  className,
}: IDataTableProps<TRow>) {
  if (rows.length === 0 && empty) return <>{empty}</>;

  return (
    <div
      className={cn("overflow-x-auto rounded-hr-lg border border-line bg-surface", className)}
      // Focusable so keyboard users can scroll a wide table.
      tabIndex={0}
      role="region"
      aria-label={caption}
    >
      <table className="w-full border-collapse text-body-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th
                key={column.id}
                scope="col"
                className={cn(
                  "bg-surface-sunken px-4 py-2.5 text-[13px] font-medium whitespace-nowrap text-ink-2",
                  column.align === "end" ? "text-right" : "text-left",
                )}
              >
                <span className={column.srOnlyHeader ? "sr-only" : undefined}>{column.header}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-surface-sunken">
              {columns.map((column) => (
                <td
                  key={column.id}
                  className={cn(
                    "border-t border-line px-4 py-3 align-middle text-ink",
                    column.align === "end" && "text-right whitespace-nowrap tabular-nums",
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
