"use client";

/**
 * Field: label, control, then a hint or an error, stacked. Wrap every Input,
 * Textarea, Select and amount input in it so forms look the same.
 *
 * The child control gets `id`, `aria-describedby` and `aria-invalid` wired
 * automatically when it is a single element. Label in Title Case, no colon;
 * optional fields say "(optional)". The error replaces the hint and says how
 * to fix it. Show errors only after the user leaves the field or continues.
 */

import { AlertCircle } from "lucide-react";
import { Children, cloneElement, isValidElement, useId } from "react";

import type { ComponentProps, ReactElement, ReactNode } from "react";

import { cn } from "../../../lib/utils";

interface IFieldProps {
  readonly label: ReactNode;
  readonly children: ReactNode;
  readonly hint?: ReactNode;
  readonly error?: ReactNode;
  readonly optional?: boolean;
  /** Override the generated id when the control needs a known id. */
  readonly id?: string;
  readonly className?: string;
}

type TControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

export function Field({ label, children, hint, error, optional, id, className }: IFieldProps) {
  const generatedId = useId();
  const controlId = id ?? `field-${generatedId}`;
  const messageId = `${controlId}-message`;
  const message = error ?? hint;

  const only = Children.count(children) === 1 ? Children.only(children) : null;
  const control = isValidElement(only)
    ? cloneElement(only as ReactElement<TControlProps>, {
        id: (only.props as TControlProps).id ?? controlId,
        "aria-describedby": message ? messageId : undefined,
        "aria-invalid": error ? true : undefined,
      })
    : children;

  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={controlId} className="text-label text-ink">
        {label}
        {optional ? <span className="font-normal text-ink-3"> (optional)</span> : null}
      </label>
      {control}
      {error ? (
        <p id={messageId} className="flex gap-1.5 text-caption text-danger-text">
          <AlertCircle className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={messageId} className="text-caption text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface IAmountInputProps extends Omit<ComponentProps<"input">, "type"> {
  /** Currency code shown inside the field, e.g. "USDC". */
  readonly currency: string;
}

/** Amount input with the currency code as a suffix. Use inside a Field. */
export function AmountInput({ currency, className, ...props }: IAmountInputProps) {
  return (
    <div className="relative">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={cn(
          "h-10 w-full rounded-hr-md border border-line-strong bg-surface px-3 pr-16 text-body text-ink tabular-nums placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus aria-invalid:border-danger-text max-sm:text-base",
          className,
        )}
        {...props}
      />
      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-body-sm text-ink-3">
        {currency}
      </span>
    </div>
  );
}
