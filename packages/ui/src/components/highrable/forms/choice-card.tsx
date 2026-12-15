"use client";

/**
 * ChoiceCard: 2–4 large radio choices, each with a title and one line, for
 * decisions that need explaining (job type, sign-up role, group privacy,
 * event location, settlement outcome). The picked one gets the accent border
 * and `accent-soft` background. Say what each choice means for the person,
 * not the system name. Inside a flow, it sits in a Steps step.
 */

import { useId } from "react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export interface IChoiceOption<TValue extends string> {
  readonly value: TValue;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly disabled?: boolean;
}

interface IChoiceCardProps<TValue extends string> {
  readonly name: string;
  /** Visible question above the choices; also the group's accessible name. */
  readonly legend: ReactNode;
  readonly options: readonly IChoiceOption<TValue>[];
  readonly value: TValue | null | undefined;
  readonly onChange: (value: TValue) => void;
  /** Hide the legend visually when the surrounding heading already asks it. */
  readonly hideLegend?: boolean;
  readonly className?: string;
}

export function ChoiceCard<TValue extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  hideLegend = false,
  className,
}: IChoiceCardProps<TValue>) {
  const baseId = useId();
  return (
    <fieldset className={cn("m-0 grid min-w-0 gap-3 border-0 p-0", className)}>
      <legend className={cn("mb-1 p-0 text-label text-ink", hideLegend && "sr-only")}>
        {legend}
      </legend>
      {options.map((option) => {
        const id = `${baseId}-${option.value}`;
        const checked = value === option.value;
        return (
          <label
            key={option.value}
            htmlFor={id}
            className={cn(
              "grid cursor-pointer grid-cols-[20px_1fr] gap-3 rounded-hr-md border border-line-strong bg-surface p-4",
              "has-[input:checked]:border-accent-text has-[input:checked]:bg-accent-soft has-[input:checked]:shadow-[inset_0_0_0_1px_var(--accent-text)]",
              "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-focus",
              option.disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <input
              id={id}
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="mt-0.5 size-[18px] accent-accent-text"
            />
            <span className="min-w-0">
              <span className="block text-[15px] leading-[22px] font-semibold text-ink">
                {option.title}
              </span>
              {option.description ? (
                <span className="block text-body-sm text-ink-2">{option.description}</span>
              ) : null}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
