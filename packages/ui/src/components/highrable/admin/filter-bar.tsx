"use client";

/**
 * FilterBar: search and filters above any admin list (dispute queue,
 * reports, members, payments). Search first, then up to three selects
 * (Status, Assignee, Date), then quick-filter TagChips ("Unassigned",
 * "Needs Stellar Check"). A count line under it ("18 disputes match") and
 * "Clear Filters" when anything is set. The parent keeps the values in the
 * URL so admins can share a view; this only shows and reports them.
 */

import { Search } from "lucide-react";

import type { ReactNode } from "react";

import { cn } from "../../../lib/utils";
import { TagChip } from "../social/tag-chip";

export interface IFilterSelect {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
}

export interface IQuickFilter {
  readonly id: string;
  readonly label: ReactNode;
  readonly on: boolean;
}

interface IFilterBarProps {
  readonly search: string;
  readonly onSearch: (value: string) => void;
  readonly searchPlaceholder?: string;
  readonly selects?: readonly IFilterSelect[];
  readonly onSelect?: (id: string, value: string) => void;
  readonly quick?: readonly IQuickFilter[];
  readonly onToggleQuick?: (id: string) => void;
  /** "18 disputes match." */
  readonly countText?: ReactNode;
  /** Shown when any filter is set. */
  readonly onClear?: () => void;
  readonly className?: string;
}

const CONTROL =
  "h-10 rounded-hr-md border border-line-strong bg-surface px-3 text-body text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-focus max-sm:text-base";

export function FilterBar({
  search,
  onSearch,
  searchPlaceholder = "Search",
  selects = [],
  onSelect,
  quick = [],
  onToggleQuick,
  countText,
  onClear,
  className,
}: IFilterBarProps) {
  return (
    <div role="search" className={cn("flex flex-wrap items-center gap-2", className)}>
      <label className="relative min-w-0 flex-[1_1_220px]">
        <span className="sr-only">{searchPlaceholder}</span>
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={searchPlaceholder}
          className={cn(CONTROL, "w-full pl-9 placeholder:text-ink-3")}
        />
      </label>
      {selects.slice(0, 3).map((select) => (
        <select
          key={select.id}
          aria-label={select.label}
          value={select.value}
          onChange={(event) => onSelect?.(select.id, event.target.value)}
          className={cn(CONTROL, "flex-[0_1_180px]")}
        >
          {select.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ))}
      {quick.map((filter) => (
        <TagChip key={filter.id} pressed={filter.on} onClick={() => onToggleQuick?.(filter.id)}>
          {filter.label}
        </TagChip>
      ))}
      {countText || onClear ? (
        <div className="w-full text-caption text-ink-2" aria-live="polite">
          {countText}
          {onClear ? (
            <>
              {" "}
              <button
                type="button"
                onClick={onClear}
                className="font-medium text-accent-text underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
              >
                Clear Filters
              </button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
