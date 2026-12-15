/**
 * ProfileChecklist: shown to a new freelancer or client on their own profile
 * and dashboard until the profile is complete. A progress bar in the mode's
 * accent, "3 of 5 Done", and items that link straight to the right editor
 * (Add a Photo, Write Your Headline, Add Your Skills, Add Your First Work,
 * Add Portfolio or Social Links). Renders nothing when everything is done.
 * Pass `onDismiss` to let the owner hide it.
 */

import { Check, XIcon } from "lucide-react";

import type { ReactNode } from "react";

import { Card } from "../core/card";

export interface IChecklistItem {
  readonly id: string;
  readonly label: ReactNode;
  readonly done: boolean;
  /** Button or link to the editor, shown while not done. */
  readonly action?: ReactNode;
}

export function ProfileChecklist({
  items,
  title = "Finish Your Profile",
  description = "Clients are more likely to hire people with a full profile.",
  onDismiss,
  className,
}: {
  readonly items: readonly IChecklistItem[];
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly onDismiss?: () => void;
  readonly className?: string;
}) {
  const done = items.filter((item) => item.done).length;
  if (items.length === 0 || done === items.length) return null;
  const percent = Math.round((done / items.length) * 100);

  return (
    <Card
      title={title}
      description={description}
      className={className}
      action={
        <span className="flex items-center gap-2">
          <span className="text-caption whitespace-nowrap text-ink-2">
            {done} of {items.length} Done
          </span>
          {onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Hide this checklist"
              className="grid size-8 place-items-center rounded-hr-md text-ink-2 hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus"
            >
              <XIcon className="size-4" aria-hidden="true" />
            </button>
          ) : null}
        </span>
      }
    >
      <div
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuemin={0}
        aria-valuemax={items.length}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${items.length} done`}
        className="h-2 overflow-hidden rounded-full bg-surface-sunken"
      >
        <span
          className="block h-full rounded-full hr-accent-fill"
          style={{ width: `${percent}%` }}
        />
      </div>
      <ul className="mt-3 mb-0 grid list-none gap-0.5 p-0">
        {items.map((item) => (
          <li
            key={item.id}
            className="grid grid-cols-[24px_1fr_auto] items-center gap-3 py-2 text-body-sm"
          >
            <span
              aria-hidden="true"
              className={
                item.done
                  ? "grid size-[22px] place-items-center rounded-full border-[1.5px] border-success-line bg-success-soft text-success-text"
                  : "size-[22px] rounded-full border-[1.5px] border-line-strong"
              }
            >
              {item.done ? <Check className="size-3.5" strokeWidth={2.5} /> : null}
            </span>
            <span className={item.done ? "text-ink-3 line-through" : "text-ink"}>
              {item.label}
              {item.done ? <span className="sr-only"> (done)</span> : null}
            </span>
            <span>{item.done ? null : item.action}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
