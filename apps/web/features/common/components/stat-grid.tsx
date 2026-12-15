import { cn } from "@repo/ui/lib/utils";
import React from "react";

import type { ReactNode } from "react";

export interface IStatGridItem {
  readonly label: string;
  readonly value: ReactNode;
  readonly note?: ReactNode;
}

/**
 * More than five figures (profile track records): the StatRow look on a fixed grid
 * of two columns on phones and four on wide screens, split by hairlines.
 */
export function StatGrid({
  items,
  className,
}: {
  readonly items: readonly IStatGridItem[];
  readonly className?: string;
}) {
  return (
    <dl
      className={cn(
        "grid grid-cols-2 gap-px overflow-hidden rounded-hr-lg border border-line bg-line lg:grid-cols-4",
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-surface px-5 py-4">
          <dt className="text-caption text-ink-2">{item.label}</dt>
          <dd className="m-0 mt-0.5 text-[20px] leading-7 font-bold wrap-break-word text-ink tabular-nums">
            {item.value}
          </dd>
          {item.note ? <dd className="m-0 text-caption text-ink-3">{item.note}</dd> : null}
        </div>
      ))}
    </dl>
  );
}
