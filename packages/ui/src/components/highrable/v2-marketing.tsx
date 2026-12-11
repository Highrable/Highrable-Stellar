"use client";

import { cn } from "@repo/ui/lib/utils";
import { Info } from "lucide-react";

import type { TTooltipTone } from "../ui/tooltip";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";
import { V2_BADGE_ACCENT_CLASS, V2_BADGE_SOLID_CLASS } from "./v2-theme";

export interface IHighrableV2BadgeProps extends ComponentPropsWithoutRef<"span"> {
  readonly children: ReactNode;
  readonly tone?: "accent" | "solid";
}

export interface IHighrableV2IconNoticeProps extends ComponentPropsWithoutRef<"span"> {
  readonly label: string;
  readonly message: ReactNode;
  readonly tone?: "neutral" | "warning" | "danger" | "success";
}

const ICON_NOTICE_CLASSES: Record<Required<IHighrableV2IconNoticeProps>["tone"], string> = {
  neutral: "border-border bg-background text-muted-foreground",
  warning: "border-amber-200 bg-amber-50 text-amber-700",
  danger: "border-red-200 bg-red-50 text-red-600",
  success: "border-emerald-200 bg-emerald-50 text-emerald-600",
};

const NOTICE_TO_TOOLTIP_TONE: Record<Required<IHighrableV2IconNoticeProps>["tone"], TTooltipTone> =
  {
    neutral: "neutral",
    warning: "warning",
    danger: "danger",
    success: "success",
  };

export function HighrableV2Badge({
  children,
  className,
  tone = "accent",
  ...props
}: IHighrableV2BadgeProps) {
  return (
    <span
      className={cn(
        "inline-block px-2.5 py-0.5 font-mono text-[0.6rem] tracking-[0.08em] uppercase",
        tone === "solid" ? V2_BADGE_SOLID_CLASS : V2_BADGE_ACCENT_CLASS,
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}

/**
 * Inline info icon that reveals a tooltip on hover.
 * Replaces the previous click-to-open Popover pattern.
 * The trigger is a non-interactive `<span>` so it doesn't
 * accidentally submit forms or steal focus from neighbouring controls.
 * @deprecated Use `TermHint` (apps/web/features/common) for term explanations
 * and `Notice` from `./core/notice` for notices; merged in Step 5.
 */
export function HighrableV2IconNotice({
  label,
  message,
  tone = "neutral",
  className,
  ...props
}: IHighrableV2IconNoticeProps) {
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          {/* span instead of button — purely presentational, no click action */}
          <span
            role="img"
            aria-label={label}
            className={cn(
              "inline-flex h-5 w-5 shrink-0 cursor-default items-center justify-center rounded-md border transition-colors select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
              ICON_NOTICE_CLASSES[tone],
              className,
            )}
            {...props}
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </TooltipTrigger>
        <TooltipContent
          side="top"
          sideOffset={6}
          tone={NOTICE_TO_TOOLTIP_TONE[tone]}
          className="max-w-xs text-sm leading-relaxed"
        >
          {message}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
