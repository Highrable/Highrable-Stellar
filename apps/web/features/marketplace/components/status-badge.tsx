import { StatusText } from "@/features/common/components/status-text";
import { getMarketplaceStatusMeta } from "@/features/marketplace/lib/escrow-status";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/ui/popover";
import React from "react";

import type { TMarketplaceStatus } from "@/features/marketplace/lib/escrow-status";

interface IStatusBadgeProps {
  readonly label: TMarketplaceStatus;
  readonly ariaLabel?: string;
}

/** Job, payment-hold or milestone status. Tapping it explains what the status means. */
export function StatusBadge({ label, ariaLabel }: IStatusBadgeProps) {
  const meta = getMarketplaceStatusMeta(label);
  const accessibleLabel = ariaLabel ?? `Status: ${meta.label}. Tap for details.`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          aria-label={accessibleLabel}
        >
          <StatusText tone={meta.tone}>{meta.label}</StatusText>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={8} className="max-w-xs text-body-sm">
        <p className="font-semibold text-ink">{meta.label}</p>
        <p className="mt-1 text-ink-2">{meta.description}</p>
      </PopoverContent>
    </Popover>
  );
}
