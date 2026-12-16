import { StatusBadge, type TStatusTone } from "@repo/ui/components/highrable/core/status-badge";
import React from "react";

import type {
  TClientTrustIndicator,
  TClientTrustTone,
} from "@/features/client-profile/lib/client-trust";

const TONES: Record<TClientTrustTone, TStatusTone> = {
  positive: "success",
  neutral: "neutral",
  warning: "warning",
  danger: "danger",
};

export function ClientReliabilityBadge({
  indicator,
}: {
  readonly indicator: TClientTrustIndicator;
}) {
  return <StatusBadge tone={TONES[indicator.tone]}>{indicator.label}</StatusBadge>;
}
