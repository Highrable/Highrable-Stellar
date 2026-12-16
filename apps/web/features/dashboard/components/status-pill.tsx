import { StatusBadge, type TStatusTone } from "@repo/ui/components/highrable/core/status-badge";
import React from "react";

const STATUS_TONES: Record<string, TStatusTone> = {
  pending: "warning",
  created: "warning",
  selected: "info",
  funded: "info",
  submitted: "info",
  open: "success",
  completed: "success",
  released: "success",
  disputed: "danger",
  cancelled: "neutral",
  not_selected: "neutral",
};

interface IStatusPillProps {
  readonly label: string;
}

function toStatusLabel(value: string): string {
  return value
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function StatusPill({ label }: IStatusPillProps) {
  const normalized = label.trim().toLowerCase();

  return (
    <StatusBadge tone={STATUS_TONES[normalized] ?? "neutral"}>
      {toStatusLabel(normalized)}
    </StatusBadge>
  );
}
