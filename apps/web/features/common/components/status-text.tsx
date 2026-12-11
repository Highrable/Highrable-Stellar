import { StatusBadge } from "@repo/ui/components/highrable/core/status-badge";
import React from "react";

import type { TStatusTone } from "@repo/ui/components/highrable/core/status-badge";
import type { ReactNode } from "react";

export type { TStatusTone };

interface IStatusTextProps {
  readonly tone?: TStatusTone;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Compact semantic badge; each state is conveyed by both its label and its colour.
 * Renders the library `StatusBadge` so older call sites share the design-system look.
 * @deprecated Use `StatusBadge` from `@repo/ui/components/highrable/core/status-badge` instead.
 */
export function StatusText({ tone = "neutral", children, className }: IStatusTextProps) {
  return (
    <StatusBadge data-tone={tone} tone={tone} className={className}>
      {children}
    </StatusBadge>
  );
}
