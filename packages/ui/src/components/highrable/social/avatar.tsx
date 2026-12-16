"use client";

/**
 * Avatar: a person's photo, or their initials when there is none. Round for
 * people, `radius-lg` square for groups and pages, so the two never mix up.
 * Sizes: `sm` 32 (comments, chat, stacks), `md` 40 (post authors, people
 * rows), `lg` 64 (showcase tray, community logos), `xl` 96 (profile and
 * community headers, with a surface-coloured ring so it sits on a cover).
 * Initials use the mode's soft colour so they never look like a status.
 *
 * AvatarStack: up to 4 overlapping faces, then a text count beside them
 * ("+12 going") for event guests and group members.
 */

import { useState } from "react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

export type TAvatarSize = "sm" | "md" | "lg" | "xl";

const SIZE: Record<TAvatarSize, string> = {
  sm: "size-(--avatar-sm) text-[12px]",
  md: "size-(--avatar-md) text-[14px]",
  lg: "size-(--avatar-lg) text-[20px]",
  xl: "size-(--avatar-xl) text-[30px] border-4 border-surface",
};

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0]![0], parts[parts.length - 1]![0]] : [parts[0]?.[0]];
  return letters.join("").toUpperCase() || "?";
}

interface IAvatarProps {
  readonly name: string;
  readonly src?: string | null;
  readonly size?: TAvatarSize;
  readonly shape?: "person" | "community";
  /** Decorative when the name is written right next to it (the default). */
  readonly decorative?: boolean;
  readonly className?: string;
}

export function Avatar({
  name,
  src,
  size = "md",
  shape = "person",
  decorative = true,
  className,
}: IAvatarProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src) && !failed;
  return (
    <span
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
      className={cn(
        "inline-grid flex-none place-items-center overflow-hidden border border-accent-line bg-accent-soft font-semibold text-accent-text",
        shape === "person" ? "rounded-full" : "rounded-hr-lg",
        SIZE[size],
        className,
      )}
    >
      {showImage ? (
        <img src={src!} alt="" className="size-full object-cover" onError={() => setFailed(true)} />
      ) : (
        initialsOf(name)
      )}
    </span>
  );
}

interface IAvatarStackProps {
  readonly people: readonly { readonly name: string; readonly src?: string | null }[];
  /** Total count, e.g. 32 members; the text says how many aren't shown. */
  readonly total?: number;
  /** Words after the number: "going", "members". */
  readonly noun?: ReactNode;
  readonly max?: number;
  readonly className?: string;
}

export function AvatarStack({ people, total, noun, max = 4, className }: IAvatarStackProps) {
  const shown = people.slice(0, max);
  const count = total ?? people.length;
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="inline-flex" aria-hidden="true">
        {shown.map((person, index) => (
          <Avatar
            key={`${person.name}-${index}`}
            name={person.name}
            src={person.src}
            size="sm"
            className={cn("border-2 border-surface", index > 0 && "-ml-2")}
          />
        ))}
      </span>
      {/* A bare number says nothing: show it with a noun, or as "+N" for hidden faces. */}
      {count > 0 && (noun !== undefined || count > shown.length) ? (
        <span className="text-caption text-ink-2">
          {count > shown.length && noun === undefined
            ? `+${count - shown.length}`
            : count.toLocaleString()}
          {noun ? <> {noun}</> : null}
        </span>
      ) : null}
    </span>
  );
}
