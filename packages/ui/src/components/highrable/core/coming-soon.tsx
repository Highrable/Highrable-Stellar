/**
 * ComingSoon: for a page or section that isn't built yet (Groups, Pages,
 * Events, reports). Tells people what's coming and sends them somewhere useful.
 *
 * Uses the EmptyState layout so empty and coming-soon screens look like one
 * family. Up to three short points. Never give a date unless the team agreed
 * one; only add "Notify Me" if signing up actually works. Pair menu items with
 * `SoonBadge`; the item still opens this page so it never feels broken.
 */

import { CheckCircle2 } from "lucide-react";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { EmptyState } from "./empty-state";

interface IComingSoonProps {
  readonly icon: LucideIcon;
  /** "[Feature] Is Coming Soon" or "[Features] Are Coming Soon". */
  readonly title: ReactNode;
  readonly description: ReactNode;
  /** Up to three short points on what people will be able to do. */
  readonly points?: readonly ReactNode[];
  /** A secondary button back to a page that works. */
  readonly action?: ReactNode;
  readonly size?: "section" | "page";
  readonly className?: string;
}

export function ComingSoon({
  icon,
  title,
  description,
  points,
  action,
  size = "page",
  className,
}: IComingSoonProps) {
  return (
    <EmptyState
      icon={icon}
      tone="accent"
      title={title}
      description={description}
      action={action}
      size={size}
      className={className}
    >
      {points && points.length > 0 ? (
        <ul className="mt-0 mb-5 grid gap-2 p-0">
          {points.slice(0, 3).map((point, index) => (
            <li
              key={index}
              className="grid list-none grid-cols-[20px_1fr] gap-2 text-body-sm text-ink-2"
            >
              <CheckCircle2 className="mt-0.5 size-4 text-accent-text" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </EmptyState>
  );
}

/** Small grey "Soon" pill beside a menu item for a feature that isn't built yet. */
export function SoonBadge({ className }: { readonly className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full border border-line bg-surface-sunken px-2 text-[11px] leading-none font-semibold text-ink-2",
        className,
      )}
    >
      Soon
    </span>
  );
}
