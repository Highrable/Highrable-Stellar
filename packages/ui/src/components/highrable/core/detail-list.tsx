/**
 * DetailList: label and value pairs for record facts (a case's job and
 * contract, a payment's IDs and dates, an account's details). Two columns,
 * one on phones.
 *
 * Labels in `ink-2`, values in `ink`. Amounts in tabular figures with their
 * currency; addresses and IDs in an AddressTile. Items with an empty value are
 * left out rather than showing "N/A".
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export interface IDetailItem {
  readonly label: ReactNode;
  readonly value: ReactNode;
}

interface IDetailListProps {
  readonly items: readonly IDetailItem[];
  readonly className?: string;
}

const isEmpty = (value: ReactNode) =>
  value === null || value === undefined || value === false || value === "";

export function DetailList({ items, className }: IDetailListProps) {
  const visible = items.filter((item) => !isEmpty(item.value));
  return (
    <dl
      className={cn(
        "m-0 grid grid-cols-1 gap-0.5 text-body-sm min-[521px]:grid-cols-[max-content_1fr] min-[521px]:gap-x-6 min-[521px]:gap-y-2",
        className,
      )}
    >
      {visible.map((item, index) => (
        <div key={index} className="contents">
          <dt className="text-ink-2">{item.label}</dt>
          <dd className="m-0 mb-2 [overflow-wrap:anywhere] text-ink min-[521px]:mb-0">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
