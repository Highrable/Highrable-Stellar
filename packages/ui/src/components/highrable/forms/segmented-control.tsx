"use client";

/**
 * SegmentedControl: a small set of mutually exclusive options shown side by
 * side ("Upload Files" / "Add a Link", "Going" / "Interested" / "Can't Go").
 * A choice, not a main action, so it never uses the gradient. For big
 * explained choices use ChoiceCard instead.
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export interface ISegmentOption<TValue extends string> {
  readonly value: TValue;
  readonly label: ReactNode;
}

interface ISegmentedControlProps<TValue extends string> {
  readonly label: string;
  readonly options: readonly ISegmentOption<TValue>[];
  readonly value: TValue | null | undefined;
  readonly onChange: (value: TValue) => void;
  readonly className?: string;
}

export function SegmentedControl<TValue extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: ISegmentedControlProps<TValue>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("inline-flex gap-[3px] rounded-hr-md bg-surface-sunken p-[3px]", className)}
    >
      {options.map((option) => {
        const pressed = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={pressed}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-[34px] rounded-[8px] px-3.5 text-[14px] font-medium text-ink-2",
              "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus",
              pressed && "bg-surface font-semibold text-ink shadow-[0_1px_2px_rgba(26,26,26,0.12)]",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
