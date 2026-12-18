"use client";

import {
  api,
  type TListPublishedServiceListingsArgs,
  type TListPublishedServiceListingsResult,
} from "@repo/convex-client";
import { usePaginatedQuery, type PaginationStatus } from "convex/react";
import { useMemo } from "react";

/** The backend caps public pages at 50 rows. */
export const PUBLISHED_SERVICE_LISTINGS_PAGE_SIZE = 12;

/** "all" means no category filter. */
export type TPublishedServiceCategoryFilter =
  | NonNullable<TListPublishedServiceListingsArgs["category"]>
  | "all";

export interface IPublishedServiceListingsFilters {
  readonly search: string;
  readonly category: TPublishedServiceCategoryFilter;
}

export type TPublishedServiceListing = TListPublishedServiceListingsResult["page"][number];

export type TPublishedServiceListingsArgs = Omit<
  TListPublishedServiceListingsArgs,
  "paginationOpts"
>;

export interface IUsePublishedServiceListingsResult {
  readonly listings: readonly TPublishedServiceListing[];
  readonly status: PaginationStatus;
  readonly isInitialLoading: boolean;
  readonly canLoadMore: boolean;
  readonly isLoadingMore: boolean;
  readonly loadMore: () => void;
}

/** Query args for the filters: blank search and "all" categories are left out. */
export function toPublishedServiceListingsArgs({
  search,
  category,
}: IPublishedServiceListingsFilters): TPublishedServiceListingsArgs {
  const trimmed = search.trim();
  return {
    ...(trimmed ? { search: trimmed } : {}),
    ...(category !== "all" ? { category } : {}),
  };
}

/**
 * Public, guest-readable service discovery (C11 `listPublishedListings`).
 * Visibility is enforced by the query; a change of filters gives new args,
 * which makes Convex restart pagination from the first page.
 */
export function usePublishedServiceListings(
  filters: IPublishedServiceListingsFilters,
): IUsePublishedServiceListingsResult {
  const { search, category } = filters;
  const args = useMemo(
    () => toPublishedServiceListingsArgs({ search, category }),
    [search, category],
  );

  const { results, status, loadMore } = usePaginatedQuery(
    api.service_listings.listPublishedListings,
    args,
    { initialNumItems: PUBLISHED_SERVICE_LISTINGS_PAGE_SIZE },
  );

  return {
    listings: results,
    status,
    isInitialLoading: status === "LoadingFirstPage",
    canLoadMore: status === "CanLoadMore",
    isLoadingMore: status === "LoadingMore",
    loadMore: () => loadMore(PUBLISHED_SERVICE_LISTINGS_PAGE_SIZE),
  };
}
