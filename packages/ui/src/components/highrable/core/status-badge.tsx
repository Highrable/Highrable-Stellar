/**
 * StatusBadge: a small pill that names where something stands (a job, a
 * payment hold, a milestone, a dispute, a deadline). The text always says the
 * status; colour only backs it up.
 *
 * Tones: `success` paid or done, `info` in progress, `warning` waiting on
 * someone, `danger` disputed or failed, `neutral` closed or not selected.
 * Map statuses to tones in one shared table in the app, never ad hoc colours.
 * Don't use badges as buttons or for counts. Replaces StatusText.
 */

import type { ComponentProps } from "react";

import { cn } from "../../../lib/utils";

export type TStatusTone = "neutral" | "info" | "success" | "warning" | "danger";

const TONE_CLASSES: Record<TStatusTone, string> = {
  neutral: "border-line bg-surface-sunken text-ink-2",
  info: "border-info-line bg-info-soft text-info-text",
  success: "border-success-line bg-success-soft text-success-text",
  warning: "border-warning-line bg-warning-soft text-warning-text",
  danger: "border-danger-line bg-danger-soft text-danger-text",
};

interface IStatusBadgeProps extends ComponentProps<"span"> {
  readonly tone?: TStatusTone;
}

export function StatusBadge({ tone = "neutral", className, ...props }: IStatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center rounded-full border px-2.5 text-[13px] leading-[18px] font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
      {...props}
    />
  );
}
