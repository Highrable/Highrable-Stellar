/**
 * EmptyState: shown where there is nothing yet. Says what will appear here and
 * gives the first thing to do.
 *
 * - `size="section"` (default): dashed border, sits where the list would be.
 * - `size="page"`: no border, larger title, for a page whose only content
 *   would be that list (Disputes with no disputes).
 * - Filtered lists: title "No [Things] Match These Filters" + "Clear Filters".
 *
 * Icon tone: `accent` when there is an action, `success` when empty is good
 * news, `neutral` otherwise. Don't show it while data is loading (use a
 * Skeleton). Replaces RouteEmptyState.
 */

import type { TIconTileTone } from "./icon-tile";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { IconTile } from "./icon-tile";

interface IEmptyStateProps {
  readonly icon: LucideIcon;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly action?: ReactNode;
  readonly tone?: TIconTileTone;
  readonly size?: "section" | "page";
  /** Extra content between the description and the action (e.g. a point list). */
  readonly children?: ReactNode;
  readonly className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = "neutral",
  size = "section",
  children,
  className,
}: IEmptyStateProps) {
  const isPage = size === "page";
  const Heading = isPage ? "h1" : "h3";
  return (
    <div
      className={cn(
        isPage
          ? "mx-auto max-w-[520px] px-6 py-12"
          : "rounded-hr-lg border border-dashed border-line-strong bg-surface px-6 py-8",
        className,
      )}
    >
      <IconTile icon={icon} tone={tone} size={isPage ? "lg" : "md"} className="mb-3" />
      <Heading
        className={cn(
          "m-0 text-ink",
          isPage ? "text-[22px] leading-[30px] font-bold" : "text-card-title",
        )}
      >
        {title}
      </Heading>
      {description ? (
        <p
          className={cn("mt-1 mb-4 max-w-[52ch] text-ink-2", isPage ? "text-body" : "text-body-sm")}
        >
          {description}
        </p>
      ) : null}
      {children}
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}
