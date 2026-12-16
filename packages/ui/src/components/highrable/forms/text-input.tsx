/**
 * TextInput and TextArea: the plain single-line and multi-line text controls
 * in the agreed look (40px tall, `line-strong` border, md corners, focus
 * outline). Always put them inside a Field so they get a label and a hint.
 * Phones get 16px text so the browser doesn't zoom in.
 */

import type { ComponentProps } from "react";

import { cn } from "../../../lib/utils";

const CONTROL =
  "w-full rounded-hr-md border border-line-strong bg-surface px-3 text-body text-ink placeholder:text-ink-3 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger-text max-sm:text-base";

export function TextInput({ className, type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} className={cn(CONTROL, "h-10", className)} {...props} />;
}

export function TextArea({ className, rows = 4, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      rows={rows}
      className={cn(CONTROL, "min-h-24 resize-y py-2.5", className)}
      {...props}
    />
  );
}
