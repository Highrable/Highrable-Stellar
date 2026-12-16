"use client";

/**
 * TagChip: a tag on a post, a skill on a profile, or a filter in search and
 * trending lists. Static chips are soft accent with accent text. Pass
 * `pressed` and `onClick` to make it a filter toggle; when on it takes the
 * mode's accent fill (orange gradient with white text for freelancers,
 * yellow for clients). Use the words people search for; keep user-typed
 * tags exactly as typed. Pass `onRemove` for an editable chip (SkillsInput).
 */

import { XIcon } from "lucide-react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

const BASE =
  "inline-flex h-7 max-w-full items-center gap-1 rounded-full border px-3 text-[13px] font-medium";
const SOFT = "border-accent-line bg-accent-soft text-accent-text";

interface ITagChipProps {
  readonly children: ReactNode;
  readonly pressed?: boolean;
  readonly onClick?: () => void;
  /** Shows an × button; `removeLabel` names it ("Remove logo design"). */
  readonly onRemove?: () => void;
  readonly removeLabel?: string;
  readonly className?: string;
}

export function TagChip({
  children,
  pressed,
  onClick,
  onRemove,
  removeLabel,
  className,
}: ITagChipProps) {
  if (onClick) {
    return (
      <button
        type="button"
        aria-pressed={Boolean(pressed)}
        onClick={onClick}
        className={cn(
          BASE,
          pressed ? "border-transparent hr-accent-fill" : SOFT,
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
          className,
        )}
      >
        <span className="truncate">{children}</span>
      </button>
    );
  }
  return (
    <span className={cn(BASE, SOFT, onRemove && "pr-1", className)}>
      <span className="truncate">{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? "Remove"}
          className="grid size-5 place-items-center rounded-full hover:bg-accent-line focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
        >
          <XIcon className="size-3" aria-hidden="true" />
        </button>
      ) : null}
    </span>
  );
}
