/**
 * PortfolioGrid: a freelancer's work: uploaded files, links to work hosted
 * elsewhere, and finished Highrable jobs they chose to show. Tiles have a
 * thumbnail (image, or a link tile with the site's name), a title and one
 * line. Highrable jobs get a "Verified Job" badge and link to the public
 * proof receipt. The owner sees an "Add Work" tile first and a per-tile menu
 * through `itemMenu` (Edit, Move, Remove; Remove uses a danger
 * ConfirmDialog). Visitors open files in the MediaViewer (`onOpen`) and links
 * in a new tab. Empty: owners get an EmptyState with Add Work; visitors get
 * nothing (the section hides).
 */

import { ImageIcon, Plus } from "lucide-react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";
import { EmptyState } from "../core/empty-state";
import { StatusBadge } from "../core/status-badge";
import { safeHref } from "../forms/rich-text";

export interface IPortfolioItem {
  readonly id: string;
  readonly kind: "file" | "link" | "job";
  readonly title: string;
  /** Client or year ("Link, 2025"). */
  readonly meta?: ReactNode;
  readonly thumbnailUrl?: string | null;
  /** Link target, or the proof receipt for jobs. */
  readonly href?: string;
  /** Site name for link tiles without a thumbnail. */
  readonly siteName?: string;
}

interface IPortfolioGridProps {
  readonly items: readonly IPortfolioItem[];
  readonly isOwner?: boolean;
  readonly onAdd?: () => void;
  readonly onOpen?: (item: IPortfolioItem) => void;
  readonly itemMenu?: (item: IPortfolioItem) => ReactNode;
  readonly className?: string;
}

const TILE =
  "relative grid grid-rows-[120px_auto] overflow-hidden rounded-hr-lg border border-line bg-surface";
/** The title's link or button covers the whole tile, so the tile is one target. */
const STRETCH =
  "outline-none after:absolute after:inset-0 after:rounded-hr-lg focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-focus";

export function PortfolioGrid({
  items,
  isOwner = false,
  onAdd,
  onOpen,
  itemMenu,
  className,
}: IPortfolioGridProps) {
  if (items.length === 0) {
    if (!isOwner) return null;
    return (
      <EmptyState
        icon={ImageIcon}
        tone="accent"
        title="Show Clients What You Can Do"
        description="Add files or links to work you're proud of."
        action={onAdd ? <Button onClick={onAdd}>Add Work</Button> : undefined}
        className={className}
      />
    );
  }

  return (
    <div className={cn("grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4", className)}>
      {isOwner && onAdd ? (
        <button
          type="button"
          onClick={onAdd}
          className="grid min-h-[200px] content-center justify-items-center gap-1.5 rounded-hr-lg border border-dashed border-line-strong bg-surface p-4 text-center text-body-sm font-medium text-ink-2 hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Plus className="size-5" aria-hidden="true" />
          <span>Add Work</span>
          <span className="text-caption font-normal text-ink-3">Upload files or add a link</span>
        </button>
      ) : null}
      {items.map((item) => {
        const href = item.kind === "file" ? null : safeHref(item.href);
        const thumb = item.thumbnailUrl ? (
          <img src={item.thumbnailUrl} alt="" className="size-full object-cover" />
        ) : item.kind === "link" ? (
          <span className="grid size-full place-items-center bg-info-soft text-caption font-semibold text-info-text">
            {item.siteName ?? "Link"}
          </span>
        ) : (
          <span className="grid size-full place-items-center bg-surface-sunken text-ink-3">
            <ImageIcon className="size-6" aria-hidden="true" />
          </span>
        );
        return (
          <article key={item.id} className={TILE}>
            <div className="overflow-hidden">{thumb}</div>
            <div className="px-4 pt-3 pb-4">
              <h3 className="m-0 text-body-sm font-semibold text-ink">
                {href ? (
                  <a
                    href={href}
                    target={item.kind === "link" ? "_blank" : undefined}
                    rel={item.kind === "link" ? "noopener noreferrer" : undefined}
                    className={STRETCH}
                  >
                    {item.title}
                    {item.kind === "link" ? (
                      <span className="sr-only"> (opens in a new tab)</span>
                    ) : null}
                  </a>
                ) : onOpen ? (
                  <button
                    type="button"
                    onClick={() => onOpen(item)}
                    className={cn(STRETCH, "text-left")}
                  >
                    {item.title}
                  </button>
                ) : (
                  item.title
                )}
              </h3>
              <div className="mt-0.5 text-caption text-ink-3">
                {item.kind === "job" ? (
                  <StatusBadge tone="success">Verified Job</StatusBadge>
                ) : (
                  item.meta
                )}
              </div>
            </div>
            {isOwner && itemMenu ? (
              <div className="absolute top-2 right-2 z-10 rounded-hr-md bg-surface">
                {itemMenu(item)}
              </div>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
