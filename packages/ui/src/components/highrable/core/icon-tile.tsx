/**
 * IconTile: the small square icon block above empty, coming-soon and error
 * states (and in file rows). Use the tone to say what kind of moment it is:
 * accent when there is something to do, success when empty is good news,
 * warning/danger for problems, neutral otherwise.
 */

import type { LucideIcon } from "lucide-react";

import { cn } from "../../../lib/utils";

export type TIconTileTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

const TONE_CLASSES: Record<TIconTileTone, string> = {
  neutral: "border-line bg-surface-sunken text-ink-2",
  accent: "border-accent-line bg-accent-soft text-accent-text",
  success: "border-success-line bg-success-soft text-success-text",
  warning: "border-warning-line bg-warning-soft text-warning-text",
  danger: "border-danger-line bg-danger-soft text-danger-text",
  info: "border-info-line bg-info-soft text-info-text",
};

interface IIconTileProps {
  readonly icon: LucideIcon;
  readonly tone?: TIconTileTone;
  /** `md` 44px for sections, `lg` 56px for whole pages. */
  readonly size?: "md" | "lg";
  readonly className?: string;
}

export function IconTile({ icon: Icon, tone = "neutral", size = "md", className }: IIconTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid flex-none place-items-center border",
        size === "lg" ? "size-14 rounded-hr-lg" : "size-11 rounded-hr-md",
        TONE_CLASSES[tone],
        className,
      )}
    >
      <Icon className={size === "lg" ? "size-[26px]" : "size-[22px]"} strokeWidth={2} />
    </span>
  );
}
