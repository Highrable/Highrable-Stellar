import { StatusText } from "@/features/common/components/status-text";
import {
  getJobSafetyDescription,
  getJobSafetyLabel,
  getJobSafetyTone,
} from "@/features/marketplace/lib/job-safety";
import { Popover, PopoverContent, PopoverTrigger } from "@repo/ui/components/ui/popover";
import React from "react";

import type { TJobSafetyStatus } from "@/features/marketplace/lib/job-safety";

interface IJobSafetyBadgeProps {
  readonly status: TJobSafetyStatus;
  readonly compact?: boolean;
}

export function JobSafetyBadge({ status, compact = false }: IJobSafetyBadgeProps) {
  const label = getJobSafetyLabel(status);
  const displayLabel = compact ? label.replace("Verified ", "") : label;
  const description = getJobSafetyDescription(status);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          aria-label={`Safety status: ${label}. Tap for details.`}
        >
          <StatusText tone={getJobSafetyTone(status)}>{displayLabel}</StatusText>
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={8} className="max-w-xs text-body-sm">
        <p className="font-semibold text-ink">{label}</p>
        <p className="mt-1 text-ink-2">{description}</p>
      </PopoverContent>
    </Popover>
  );
}
