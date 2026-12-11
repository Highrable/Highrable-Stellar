import { cn } from "@repo/ui/lib/utils";
import React from "react";

import type { ReactNode } from "react";

interface IStatCardProps {
  readonly label: string;
  readonly value: ReactNode;
  readonly description?: ReactNode;
  readonly className?: string;
}

/**
 * A single figure with its label. Group several inside a `divide-x` row rather than separate boxes.
 * @deprecated Use `StatRow` from `@repo/ui/components/highrable/core/stat-row` instead.
 */
export function StatCard({ label, value, description, className }: IStatCardProps) {
  return (
    <div className={cn("min-w-0 rounded-lg px-4 py-4", className)}>
      <p className="text-caption text-ink-2">{label}</p>
      <div className="mt-1 truncate text-xl leading-tight font-semibold text-ink tabular-nums">
        {value}
      </div>
      {description ? (
        <p className="mt-1 text-caption leading-snug text-ink-3">{description}</p>
      ) : null}
    </div>
  );
}
