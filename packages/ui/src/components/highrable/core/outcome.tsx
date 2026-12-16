"use client";

/**
 * Outcome: what people see right after an important action succeeds.
 *
 * The title echoes the button ("Release Payment" → "Payment Released"), one
 * line of detail, then a numbered "What Happens Next" list (2–3 real steps),
 * and one primary action toward the next useful place (optional secondary).
 * Replaces the step content in place, or shows inside the dialog that started
 * the action. Focus moves to the title so screen readers announce it.
 */

import { Check } from "lucide-react";
import { useEffect, useRef } from "react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

interface IOutcomeProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** Real sequence only; 2–3 short items. */
  readonly next?: readonly ReactNode[];
  readonly actions?: ReactNode;
  readonly className?: string;
}

export function Outcome({ title, description, next, actions, className }: IOutcomeProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  return (
    <div className={cn("text-left", className)}>
      <span
        aria-hidden="true"
        className="grid size-10 place-items-center rounded-full border border-success-line bg-success-soft text-success-text"
      >
        <Check className="size-5" strokeWidth={2.5} />
      </span>
      <h2
        ref={titleRef}
        tabIndex={-1}
        className="mt-3 mb-1 text-section-title text-ink outline-none"
      >
        {title}
      </h2>
      {description ? <p className="m-0 text-body-sm text-ink-2">{description}</p> : null}
      {next && next.length > 0 ? (
        <>
          <h3 className="mt-4 mb-0 text-label text-ink">What Happens Next</h3>
          <ol className="mt-1 mb-0 grid p-0">
            {next.map((item, index) => (
              <li
                key={index}
                className="grid list-none grid-cols-[24px_1fr] gap-2 py-1.5 text-body-sm text-ink-2"
              >
                <span
                  aria-hidden="true"
                  className="grid size-[22px] place-items-center rounded-full border border-line-strong text-[12px] font-semibold text-ink"
                >
                  {index + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        </>
      ) : null}
      {actions ? <div className="mt-5 flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}
