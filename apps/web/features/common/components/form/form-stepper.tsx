"use client";

import { Button as AppButton } from "@repo/ui/components/ui/button";
import { Progress } from "@repo/ui/components/ui/progress";
import { cn } from "@repo/ui/lib/utils";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import React, { useId, useRef } from "react";

import type { KeyboardEvent, ReactNode } from "react";

export interface IFormStep {
  readonly id: string;
  /** Short tab title ("Details"). */
  readonly title: string;
  /** One plain-language sentence that says what this step is for. */
  readonly hint: string;
  /** Marks the step as needing attention (for example after a failed submit). */
  readonly hasError?: boolean;
  /** Prevents pointer and keyboard navigation until this step is available. */
  readonly disabled?: boolean;
  /** Marks a step complete independently of its position in the step list. */
  readonly isComplete?: boolean;
  /** Explains why a disabled step is unavailable. */
  readonly disabledReason?: string;
}

interface IFormStepTabsProps {
  readonly steps: readonly IFormStep[];
  readonly activeIndex: number;
  readonly onSelect: (index: number) => void;
  readonly idPrefix?: string;
  readonly className?: string;
  /** Show the active step's title and hint under the tabs. */
  readonly showStepSummary?: boolean;
  /** Accessible name for the tab strip. */
  readonly ariaLabel?: string;
  /** Overrides the position-based progress (0–100), e.g. share of finished workflow steps. */
  readonly progressValue?: number;
  readonly progressLabel?: string;
  /** Text under the progress bar. Defaults to "Step N of M". */
  readonly progressText?: ReactNode;
  /** Keeps each step readable and lets a long strip scroll sideways on small screens. */
  readonly scrollable?: boolean;
}

/** Numbered tab strip that doubles as a progress indicator. Steps stay clickable. */
export function FormStepTabs({
  steps,
  activeIndex,
  onSelect,
  idPrefix,
  className,
  showStepSummary = true,
  ariaLabel = "Form steps",
  progressValue,
  progressLabel = "Form progress",
  progressText,
  scrollable = false,
}: IFormStepTabsProps) {
  const generatedId = useId();
  const prefix = idPrefix ?? generatedId;
  const active = steps[activeIndex];
  const tabListRef = useRef<HTMLDivElement>(null);
  const progress =
    progressValue ?? (steps.length > 0 ? ((activeIndex + 1) / steps.length) * 100 : 0);

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const tabList = tabListRef.current;
    const currentIndex = Number(event.currentTarget.dataset.stepIndex);
    if (!tabList || !Number.isInteger(currentIndex) || steps.length === 0) return;

    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      for (let offset = 1; offset < steps.length; offset += 1) {
        const candidate = (currentIndex + offset) % steps.length;
        if (!steps[candidate]?.disabled) {
          nextIndex = candidate;
          break;
        }
      }
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      for (let offset = 1; offset < steps.length; offset += 1) {
        const candidate = (currentIndex - offset + steps.length) % steps.length;
        if (!steps[candidate]?.disabled) {
          nextIndex = candidate;
          break;
        }
      }
    } else if (event.key === "Home") {
      nextIndex = steps.findIndex((step) => !step.disabled);
    } else if (event.key === "End") {
      nextIndex = steps.reduce((lastEnabled, step, index) => {
        return step.disabled ? lastEnabled : index;
      }, -1);
    }

    if (nextIndex === null || nextIndex < 0) return;
    event.preventDefault();
    const nextTab = tabList.querySelector<HTMLButtonElement>(`[data-step-index="${nextIndex}"]`);
    if (!nextTab || nextTab.disabled) return;
    nextTab.focus();
    onSelect(nextIndex);
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className={scrollable ? "-mx-1 overflow-x-auto px-1 pb-1" : undefined}>
        <div
          ref={tabListRef}
          role="tablist"
          aria-label={ariaLabel}
          className="grid gap-0"
          style={{
            gridTemplateColumns: `repeat(${steps.length}, ${scrollable ? "minmax(6rem, 1fr)" : "minmax(0, 1fr)"})`,
          }}
        >
          {steps.map((step, index) => {
            const isActive = index === activeIndex;
            const isDone =
              !step.hasError && (step.isComplete ?? (index < activeIndex && !step.disabled));

            return (
              <div key={step.id} className="relative flex min-w-0 justify-center">
                {index < steps.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute top-4 right-[-50%] left-1/2 z-0 h-px",
                      isDone ? "bg-(--mode-solid)" : "bg-border",
                    )}
                  />
                ) : null}
                <button
                  type="button"
                  role="tab"
                  data-step-index={index}
                  id={`${prefix}-tab-${step.id}`}
                  aria-selected={isActive}
                  aria-controls={`${prefix}-panel-${step.id}`}
                  aria-describedby={step.disabledReason ? `${prefix}-hint-${step.id}` : undefined}
                  tabIndex={isActive ? 0 : -1}
                  disabled={step.disabled}
                  title={step.disabledReason}
                  onClick={() => {
                    if (!step.disabled) onSelect(index);
                  }}
                  onKeyDown={handleTabKeyDown}
                  className={cn(
                    "group relative z-10 flex min-w-0 flex-col items-center gap-2 rounded-lg px-1 pb-1 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    step.disabled ? "cursor-not-allowed opacity-50" : "",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                      step.hasError
                        ? "border-red-600 bg-red-600 text-white"
                        : isActive || isDone
                          ? "border-(--mode-solid) bg-(--mode-solid) text-(--mode-on)"
                          : "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {isDone ? <Check className="size-4" aria-hidden="true" /> : index + 1}
                  </span>
                  <span
                    className={cn(
                      "max-w-full truncate font-sans text-[11px] leading-tight font-semibold sm:text-xs",
                      isActive ? "text-foreground" : "text-muted-foreground",
                      step.hasError ? "text-red-700 dark:text-red-300" : "",
                    )}
                  >
                    {step.title}
                  </span>
                </button>
                {step.disabledReason ? (
                  <span id={`${prefix}-hint-${step.id}`} className="sr-only">
                    {step.disabledReason}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <Progress
        value={progress}
        aria-label={progressLabel}
        className="h-1.5 bg-muted [&_[data-slot=progress-indicator]]:bg-(--mode-solid)"
      />

      <p className="text-xs text-muted-foreground">
        {progressText ?? `Step ${activeIndex + 1} of ${steps.length}`}
      </p>

      {showStepSummary && active ? (
        <div>
          <p className="hr-text-primary font-sans text-base font-semibold">{active.title}</p>
          <p className="hr-text-secondary mt-0.5 font-sans text-sm">{active.hint}</p>
        </div>
      ) : null}
    </div>
  );
}

interface IFormStepPanelProps {
  readonly stepId: string;
  readonly isActive: boolean;
  readonly idPrefix: string;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * One tab's content. Inactive panels stay mounted (just hidden) so typed values, uploads and
 * validation state survive moving between steps.
 */
export function FormStepPanel({
  stepId,
  isActive,
  idPrefix,
  children,
  className,
}: IFormStepPanelProps) {
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${stepId}`}
      aria-labelledby={`${idPrefix}-tab-${stepId}`}
      hidden={!isActive}
      className={cn("space-y-8", className)}
    >
      {children}
    </div>
  );
}

interface IFormStepNavProps {
  readonly activeIndex: number;
  readonly stepCount: number;
  readonly onBack: () => void;
  readonly onNext: () => void;
  /** Rendered in place of the Next button on the last step (usually the submit button). */
  readonly finalAction?: ReactNode;
  readonly nextLabel?: string;
  readonly nextDisabled?: boolean;
  readonly className?: string;
}

/** Back / Next buttons shared by every stepped form. */
export function FormStepNav({
  activeIndex,
  stepCount,
  onBack,
  onNext,
  finalAction,
  nextLabel = "Next step",
  nextDisabled,
  className,
}: IFormStepNavProps) {
  const isLast = activeIndex === stepCount - 1;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6",
        className,
      )}
    >
      <AppButton
        type="button"
        variant="outline"
        onClick={onBack}
        disabled={activeIndex === 0}
        className="gap-2 rounded-md px-4"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </AppButton>
      {isLast ? (
        finalAction
      ) : (
        <AppButton
          type="button"
          onClick={onNext}
          disabled={nextDisabled}
          className="hr-v2-button-primary gap-2 rounded-md px-4"
        >
          {nextLabel}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </AppButton>
      )}
    </div>
  );
}
