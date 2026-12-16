/**
 * SectionHeading: a title for a group of cards or rows that sits on the page,
 * not inside a container. Optional one-line description and an action on the
 * right (secondary or ghost). Use Card's own title for a single container.
 * Replaces SectionHeading (features/common) and AdminSection's header.
 */

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";

interface ISectionHeadingProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
  readonly as?: "h2" | "h3";
  readonly id?: string;
  readonly className?: string;
}

export function SectionHeading({
  title,
  description,
  action,
  as: Heading = "h2",
  id,
  className,
}: ISectionHeadingProps) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <Heading id={id} className="m-0 text-section-title text-ink">
          {title}
        </Heading>
        {description ? <p className="mt-0.5 mb-0 text-body-sm text-ink-2">{description}</p> : null}
      </div>
      {action ? <div className="flex flex-none flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
