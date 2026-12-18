"use client";

import { ProductPageHero } from "@/features/common";
import {
  usePublishedServiceListings,
  type IPublishedServiceListingsFilters,
  type TPublishedServiceCategoryFilter,
  type TPublishedServiceListing,
} from "@/features/services/hooks/use-published-service-listings";
import {
  SERVICE_CATEGORIES,
  SERVICE_LISTING_LIMITS,
  getServiceCategoryLabel,
  getServiceDetailHref,
} from "@/features/services/lib/listing-fields";
import { EmptyState } from "@repo/ui/components/highrable/core/empty-state";
import { Notice } from "@repo/ui/components/highrable/core/notice";
import { Skeleton, SkeletonGroup } from "@repo/ui/components/highrable/core/skeleton";
import { Button } from "@repo/ui/components/ui/button";
import { Input } from "@repo/ui/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/ui/native-select";
import { Loader2, SearchX, Store } from "lucide-react";
import Link from "next/link";
import { Component, useEffect, useState } from "react";
import * as React from "react";

import type { ReactNode } from "react";

/** Typing pauses this long before a search query opens. */
export const SERVICE_SEARCH_DEBOUNCE_MS = 300;

const SEARCH_INPUT_ID = "service-discovery-search";
const CATEGORY_SELECT_ID = "service-discovery-category";
const LOAD_ERROR = "Could not load services. Check your connection and try again.";

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

/** Public service discovery: search by title, filter by category, page through results. */
export function ServiceDiscoveryPage() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<TPublishedServiceCategoryFilter>("all");

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchInput), SERVICE_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const trimmedSearch = search.trim();
  const hasActiveFilters = searchInput.trim().length > 0 || category !== "all";
  const clearFilters = () => {
    setSearchInput("");
    setSearch("");
    setCategory("all");
  };

  return (
    <main className="grid gap-6">
      <ProductPageHero
        title="Browse Services"
        description="Find services freelancers offer on Highrable. Search matches service titles and shows the closest matches first; browsing shows the newest services first."
        actions={
          <Button asChild variant="outline" className="h-11 rounded-full px-6 font-semibold">
            <Link href="/marketplace">Browse jobs</Link>
          </Button>
        }
      />

      <section
        aria-labelledby="service-discovery-results-title"
        className="grid gap-5 rounded-hr-lg border border-line bg-surface p-4 sm:p-6"
      >
        <h2 id="service-discovery-results-title" className="m-0 text-section-title text-ink">
          Services
        </h2>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="grid flex-1 gap-1.5">
            <label htmlFor={SEARCH_INPUT_ID} className="text-label text-ink">
              Search services
            </label>
            <Input
              id={SEARCH_INPUT_ID}
              type="search"
              value={searchInput}
              maxLength={SERVICE_LISTING_LIMITS.title.max}
              placeholder="Search by service title"
              onChange={(event) => setSearchInput(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={CATEGORY_SELECT_ID} className="text-label text-ink">
              Category
            </label>
            <NativeSelect
              id={CATEGORY_SELECT_ID}
              value={category}
              className="sm:min-w-48"
              onChange={(event) =>
                setCategory(event.target.value as TPublishedServiceCategoryFilter)
              }
            >
              <NativeSelectOption value="all">All categories</NativeSelectOption>
              {SERVICE_CATEGORIES.map((entry) => (
                <NativeSelectOption key={entry.value} value={entry.value}>
                  {entry.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          {hasActiveFilters ? (
            <Button type="button" variant="ghost" onClick={clearFilters}>
              Clear Filters
            </Button>
          ) : null}
        </div>

        <ServiceDiscoveryBoundary key={`${trimmedSearch}|${category}`}>
          <ServiceDiscoveryResults
            filters={{ search: trimmedSearch, category }}
            hasActiveFilters={trimmedSearch.length > 0 || category !== "all"}
            onClearFilters={clearFilters}
          />
        </ServiceDiscoveryBoundary>
      </section>
    </main>
  );
}

function ServiceDiscoveryResults({
  filters,
  hasActiveFilters,
  onClearFilters,
}: {
  readonly filters: IPublishedServiceListingsFilters;
  readonly hasActiveFilters: boolean;
  readonly onClearFilters: () => void;
}) {
  const { listings, isInitialLoading, canLoadMore, isLoadingMore, loadMore } =
    usePublishedServiceListings(filters);

  if (isInitialLoading) return <ServiceDiscoverySkeleton />;

  if (listings.length === 0) {
    return hasActiveFilters ? (
      <EmptyState
        icon={SearchX}
        tone="accent"
        title="No Services Match These Filters"
        description="Try a different title or category."
        action={
          <Button type="button" variant="outline" onClick={onClearFilters}>
            Clear Filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={Store}
        title="No Services Published Yet"
        description="Services freelancers publish on Highrable will appear here."
      />
    );
  }

  return (
    <div className="grid gap-4">
      <p className="sr-only" aria-live="polite">
        {listings.length === 1 ? "1 service shown" : `${listings.length} services shown`}
      </p>
      <ul aria-label="Services" className="m-0 grid list-none gap-3 p-0 md:grid-cols-2">
        {listings.map((listing) => (
          <ServiceDiscoveryCard key={listing._id} listing={listing} />
        ))}
      </ul>
      {canLoadMore || isLoadingMore ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            disabled={isLoadingMore}
            aria-busy={isLoadingMore || undefined}
            onClick={loadMore}
          >
            {isLoadingMore ? (
              <Loader2
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden="true"
              />
            ) : null}
            Load more services
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function ServiceDiscoveryCard({ listing }: { readonly listing: TPublishedServiceListing }) {
  return (
    <li className="grid gap-1 rounded-hr-lg border border-line bg-surface p-4">
      <h3 className="m-0 text-card-title text-ink">
        <Link
          href={getServiceDetailHref(listing._id)}
          className="rounded-sm break-words hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {listing.title}
        </Link>
      </h3>
      <p className="m-0 flex flex-wrap items-center gap-2 text-body-sm text-ink-2">
        <span>{getServiceCategoryLabel(listing.category)}</span>
        {listing.publishedAt !== undefined ? (
          <span>
            Published{" "}
            <time dateTime={new Date(listing.publishedAt).toISOString()}>
              {DATE_FORMAT.format(listing.publishedAt)}
            </time>
          </span>
        ) : null}
      </p>
    </li>
  );
}

function ServiceDiscoverySkeleton() {
  return (
    <SkeletonGroup label="Loading services" className="grid gap-3">
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="rounded-hr-lg border border-line bg-surface p-4">
          <Skeleton variant="title" width="45%" />
          <Skeleton width="30%" />
        </div>
      ))}
    </SkeletonGroup>
  );
}

/**
 * Catches a failed results query. Keyed by the filters, so changing a filter
 * also clears the error; Retry remounts the subscription.
 */
class ServiceDiscoveryBoundary extends Component<
  { readonly children: ReactNode },
  { readonly failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Notice
        tone="danger"
        role="alert"
        title="Couldn't load services"
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => this.setState({ failed: false })}
          >
            Retry
          </Button>
        }
      >
        {LOAD_ERROR}
      </Notice>
    );
  }
}
