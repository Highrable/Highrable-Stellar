"use client";

/**
 * Step flow: the frame for every multi-step flow (sign-up, posting a job,
 * funding, hiring, submitting work, opening or settling a dispute).
 *
 * - `Steps`: "Step 2 of 4", the current step's title, and a bar with one
 *   segment per step (done = ink, current = mode gradient, next = line).
 *   Step names show under the bar from 640px up. Never hide the count.
 * - `StepNav`: Back on the left (secondary), one primary button on the right
 *   that names the next thing ("Continue to Budget"; on the last step the real
 *   action, "Post Job"). On phones the primary goes full width on top.
 * - `StepFlow`: a container that owns the current step and the entered values,
 *   so going back never loses data. Pass `storageKey` to keep a draft on this
 *   device. Validation stays in the feature (`onNext` may return false).
 *
 * A step that moves money or can't be undone ends in a ConfirmDialog, then an
 * Outcome.
 */

import { Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";

export interface IStepDefinition {
  readonly id: string;
  readonly title: string;
}

interface IStepsProps {
  readonly steps: readonly IStepDefinition[];
  readonly current: string;
  readonly className?: string;
}

export function Steps({ steps, current, className }: IStepsProps) {
  const currentIndex = Math.max(
    0,
    steps.findIndex((step) => step.id === current),
  );
  const currentStep = steps[currentIndex];
  const stateOf = (index: number) =>
    index < currentIndex ? "done" : index === currentIndex ? "current" : "todo";

  return (
    <div className={cn("min-w-0", className)}>
      <p className="m-0 text-caption text-ink-2">
        Step {currentIndex + 1} of {steps.length}
      </p>
      <h2 className="mt-0.5 mb-3 text-section-title text-ink">{currentStep?.title}</h2>
      <div
        className="grid auto-cols-fr grid-flow-col gap-1"
        role="progressbar"
        aria-label="Progress"
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={currentIndex + 1}
        aria-valuetext={`Step ${currentIndex + 1} of ${steps.length}: ${currentStep?.title ?? ""}`}
      >
        {steps.map((step, index) => {
          const state = stateOf(index);
          return (
            <span
              key={step.id}
              data-state={state}
              className={cn(
                "h-1.5 rounded-hr-sm",
                state === "done" && "bg-ink",
                state === "current" && "hr-accent-fill",
                state === "todo" && "bg-line",
              )}
            />
          );
        })}
      </div>
      <ol className="mt-2 hidden auto-cols-fr grid-flow-col gap-1 p-0 text-caption text-ink-3 sm:grid">
        {steps.map((step, index) => {
          const state = stateOf(index);
          return (
            <li
              key={step.id}
              data-state={state}
              aria-current={state === "current" ? "step" : undefined}
              className={cn(
                "list-none truncate",
                state === "current" && "font-semibold text-ink",
                state === "done" && "text-ink-2",
              )}
            >
              {step.title}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface IStepNavProps {
  readonly nextLabel: string;
  readonly onNext: () => void;
  readonly onBack?: () => void;
  readonly backLabel?: string;
  /** Shows a spinner and disables both buttons. */
  readonly pending?: boolean;
  /** Label while pending, e.g. "Posting Job…". */
  readonly pendingLabel?: string;
  readonly nextDisabled?: boolean;
  /** Small note on the left, e.g. "Saved on this device". */
  readonly note?: ReactNode;
  readonly nextType?: "button" | "submit";
  readonly className?: string;
}

export function StepNav({
  nextLabel,
  onNext,
  onBack,
  backLabel = "Back",
  pending = false,
  pendingLabel,
  nextDisabled = false,
  note,
  nextType = "button",
  className,
}: IStepNavProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {onBack ? (
          <Button type="button" variant="outline" onClick={onBack} disabled={pending}>
            {backLabel}
          </Button>
        ) : null}
        {note ? <span className="text-caption text-ink-3">{note}</span> : null}
      </div>
      <Button
        type={nextType}
        variant="primary"
        onClick={nextType === "button" ? onNext : undefined}
        disabled={pending || nextDisabled}
        aria-busy={pending || undefined}
        className="max-sm:order-first max-sm:h-12 max-sm:w-full"
      >
        {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
        {pending && pendingLabel ? pendingLabel : nextLabel}
      </Button>
    </div>
  );
}

export interface IStepFlowApi<TValues> {
  readonly step: IStepDefinition;
  readonly index: number;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly values: TValues;
  /** Merge a partial update into the kept values. */
  readonly update: (patch: Partial<TValues>) => void;
  readonly goTo: (id: string) => void;
  readonly next: () => void;
  readonly back: () => void;
  readonly pending: boolean;
  /** Clears the saved device draft, e.g. after the flow completes. */
  readonly clearDraft: () => void;
}

interface IStepFlowProps<TValues> {
  readonly steps: readonly IStepDefinition[];
  readonly initialValues: TValues;
  /** Body for the current step. */
  readonly children: (api: IStepFlowApi<TValues>) => ReactNode;
  /** Label for the primary button on each step. */
  readonly nextLabel: (api: IStepFlowApi<TValues>) => string;
  /** Validate the current step. Return false to stay. */
  readonly onNext?: (stepId: string, values: TValues) => boolean | Promise<boolean>;
  /** Runs on the last step's primary button. */
  readonly onComplete: (values: TValues) => void | Promise<void>;
  /** Keep a draft in localStorage under this key ("Saved on this device"). */
  readonly storageKey?: string;
  readonly pendingLabel?: string;
  readonly className?: string;
}

function readDraft<TValues>(key: string | undefined): Partial<TValues> | null {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Partial<TValues>) : null;
  } catch {
    return null;
  }
}

export function StepFlow<TValues extends Record<string, unknown>>({
  steps,
  initialValues,
  children,
  nextLabel,
  onNext,
  onComplete,
  storageKey,
  pendingLabel,
  className,
}: IStepFlowProps<TValues>) {
  const [index, setIndex] = useState(0);
  const [values, setValues] = useState<TValues>(initialValues);
  const [pending, setPending] = useState(false);
  const [restored, setRestored] = useState(false);
  const headingRef = useRef<HTMLDivElement>(null);

  // Restore after hydration so server and client render the same first frame.
  useEffect(() => {
    const draft = readDraft<TValues>(storageKey);
    if (draft) setValues((current) => ({ ...current, ...draft }));
    setRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (!storageKey || !restored) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(values));
    } catch {
      // Storage can be full or blocked; the flow still works without a draft.
    }
  }, [storageKey, values, restored]);

  const step = steps[index] ?? steps[0]!;
  const isFirst = index === 0;
  const isLast = index === steps.length - 1;

  const update = useCallback((patch: Partial<TValues>) => {
    setValues((current) => ({ ...current, ...patch }));
  }, []);
  const clearDraft = useCallback(() => {
    if (storageKey) window.localStorage.removeItem(storageKey);
  }, [storageKey]);
  const move = (nextIndex: number) => {
    setIndex(Math.min(Math.max(nextIndex, 0), steps.length - 1));
    headingRef.current?.focus();
  };
  const goTo = (id: string) => move(steps.findIndex((candidate) => candidate.id === id));
  const back = () => move(index - 1);
  const next = async () => {
    setPending(true);
    try {
      const ok = onNext ? await onNext(step.id, values) : true;
      if (!ok) return;
      if (isLast) await onComplete(values);
      else move(index + 1);
    } finally {
      setPending(false);
    }
  };

  const api: IStepFlowApi<TValues> = {
    step,
    index,
    isFirst,
    isLast,
    values,
    update,
    goTo,
    next: () => void next(),
    back,
    pending,
    clearDraft,
  };

  return (
    <div className={cn("grid max-w-form gap-6", className)}>
      <div ref={headingRef} tabIndex={-1} className="outline-none">
        <Steps steps={steps} current={step.id} />
      </div>
      <div className="grid gap-5">{children(api)}</div>
      <StepNav
        nextLabel={nextLabel(api)}
        onNext={api.next}
        onBack={isFirst ? undefined : back}
        pending={pending}
        pendingLabel={isLast ? pendingLabel : undefined}
        note={storageKey ? "Saved on this device" : undefined}
      />
    </div>
  );
}
