/**
 * PersonRow: one person in a list: people search, suggestions, followers,
 * group members, event guests. Avatar (md), name, one line (headline, or
 * "Available for Work" in success colour with `available`), and one action on
 * the right (Follow as an outline button; "Following" as ghost; Message;
 * Invite). Rows stacked together get a divider between them. Follow errors
 * show in small danger text under the action via `error`.
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Avatar } from "./avatar";

export interface IPersonSummary {
  readonly name: string;
  readonly avatarUrl?: string | null;
  readonly headline?: ReactNode;
  readonly available?: boolean;
}

interface IPersonRowProps {
  readonly person: IPersonSummary;
  readonly href?: string;
  readonly action?: ReactNode;
  /** Extra items before the action, e.g. a role StatusBadge. */
  readonly meta?: ReactNode;
  readonly error?: ReactNode;
  readonly className?: string;
}

export function PersonRow({ person, href, action, meta, error, className }: IPersonRowProps) {
  const name = href ? (
    <a
      href={href}
      className="rounded-[2px] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {person.name}
    </a>
  ) : (
    person.name
  );
  return (
    <div className={cn("flex items-center gap-3 py-3 [&+&]:border-t [&+&]:border-line", className)}>
      <Avatar name={person.name} src={person.avatarUrl} size="md" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] leading-[22px] font-semibold text-ink">{name}</div>
        {person.available ? (
          <div className="text-caption text-success-text">Available for Work</div>
        ) : person.headline ? (
          <div className="truncate text-caption text-ink-2">{person.headline}</div>
        ) : null}
      </div>
      {meta}
      {action || error ? (
        <div className="grid flex-none justify-items-end gap-1">
          {action}
          {error ? <p className="m-0 text-caption text-danger-text">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
