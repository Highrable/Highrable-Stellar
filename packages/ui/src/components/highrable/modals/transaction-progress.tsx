/**
 * TransactionProgress: a Stellar action moving through its steps, so nobody
 * wonders whether to click again. One component for funding, releasing
 * payment, marking a dispute, settling, and admin access changes.
 *
 * Each step is `done` (green tick), `current` (spinner), `next` (accent ring,
 * waiting for the person to start it), `todo` (empty) or `failed` (red). The current step's `detail` says what the person should do
 * ("Waiting for you to approve in your wallet") or what we're waiting for
 * ("Usually takes a few seconds"). Done steps show their `time`; admins can
 * get a `link` ("View on Stellar Expert").
 *
 * Display only: it never sends anything. An uncertain result is handled by
 * the parent with a "Check Status" button that only looks the saved
 * transaction up again.
 */

import { Check, Loader2 } from "lucide-react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export type TTransactionStepState = "done" | "current" | "next" | "todo" | "failed";

export interface ITransactionStep {
  readonly id: string;
  readonly title: ReactNode;
  readonly state: TTransactionStepState;
  readonly detail?: ReactNode;
  /** Shown beside done steps, e.g. "10:14". */
  readonly time?: ReactNode;
  readonly link?: { readonly href: string; readonly label: string };
}

const DOT: Record<TTransactionStepState, string> = {
  done: "border-success-line bg-success-soft text-success-text",
  current: "border-accent-text text-accent-text",
  next: "border-accent-text text-accent-text",
  todo: "border-line-strong text-ink-3",
  failed: "border-danger-line bg-danger-soft text-danger-text",
};

const STATE_LABEL: Record<TTransactionStepState, string> = {
  done: "Done",
  current: "In progress",
  next: "Ready to start",
  todo: "Not started",
  failed: "Failed",
};

export function TransactionProgress({
  steps,
  label = "Transaction progress",
  className,
}: {
  readonly steps: readonly ITransactionStep[];
  readonly label?: string;
  readonly className?: string;
}) {
  return (
    <ol
      aria-label={label}
      aria-live="polite"
      className={cn("m-0 grid list-none gap-0.5 p-0", className)}
    >
      {steps.map((step) => (
        <li
          key={step.id}
          data-state={step.state}
          aria-current={step.state === "current" ? "step" : undefined}
          className="grid grid-cols-[28px_1fr_auto] items-start gap-3 py-2.5 text-body-sm"
        >
          <span
            aria-hidden="true"
            className={cn(
              "grid size-6 place-items-center rounded-full border-[1.5px] text-[12px] font-semibold",
              DOT[step.state],
            )}
          >
            {step.state === "done" ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
            {step.state === "current" ? (
              <Loader2 className="size-3 animate-spin motion-reduce:animate-[spin_2s_linear_infinite]" />
            ) : null}
            {step.state === "failed" ? "!" : null}
          </span>
          <span className="min-w-0">
            <span
              className={cn(
                "block",
                step.state === "todo" ? "font-medium text-ink-3" : "font-semibold text-ink",
              )}
            >
              {step.title}
              <span className="sr-only">, {STATE_LABEL[step.state]}</span>
            </span>
            {step.detail ? (
              <span
                className={cn(
                  "block text-caption",
                  step.state === "failed" ? "text-danger-text" : "text-ink-2",
                )}
              >
                {step.detail}
              </span>
            ) : null}
          </span>
          <span className="text-right text-caption whitespace-nowrap text-ink-3">
            {step.time}
            {step.link ? (
              <a
                href={step.link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="block font-medium text-accent-text underline underline-offset-3"
              >
                {step.link.label}
              </a>
            ) : null}
          </span>
        </li>
      ))}
    </ol>
  );
}
