// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type TStatus = "LoadingFirstPage" | "CanLoadMore" | "LoadingMore" | "Exhausted";

const mocks = vi.hoisted(() => ({
  state: {
    results: [] as unknown[],
    status: "Exhausted" as TStatus,
    throwError: false,
    /**
     * When set, results are derived from the query args like the C11 contract:
     * exact category match, case-insensitive title substring match.
     */
    catalog: null as null | { title: string; category: string }[],
  },
  loadMore: vi.fn(),
  usePaginatedQuery: vi.fn(),
}));

vi.mock("@repo/convex-client", () => ({
  api: { service_listings: { listPublishedListings: "listPublishedListings" } },
}));

vi.mock("convex/react", () => ({
  usePaginatedQuery: (...args: unknown[]) => {
    mocks.usePaginatedQuery(...args);
    if (mocks.state.throwError) throw new Error("network down");
    const { search, category } = (args[1] ?? {}) as { search?: string; category?: string };
    const results = mocks.state.catalog
      ? mocks.state.catalog.filter(
          (listing) =>
            (category === undefined || listing.category === category) &&
            (search === undefined || listing.title.toLowerCase().includes(search.toLowerCase())),
        )
      : mocks.state.results;
    return {
      results,
      status: mocks.state.status,
      isLoading: mocks.state.status === "LoadingFirstPage" || mocks.state.status === "LoadingMore",
      loadMore: mocks.loadMore,
    };
  },
}));

vi.mock("@/features/common", () => ({
  ProductPageHero: ({
    title,
    description,
    actions,
  }: {
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
  }) => (
    <header>
      <h1>{title}</h1>
      <p>{description}</p>
      {actions}
    </header>
  ),
}));

import { ServiceDiscoveryPage } from "./service-discovery-page";

const PUBLISHED_AT = Date.UTC(2026, 11, 10, 12);

function row(id: string, title: string, overrides: Record<string, unknown> = {}) {
  return { _id: id, title, category: "design", publishedAt: PUBLISHED_AT, ...overrides };
}

function lastArgs() {
  return mocks.usePaginatedQuery.mock.lastCall?.[1];
}

function searchInput() {
  return screen.getByLabelText("Search services") as HTMLInputElement;
}

function categorySelect() {
  return screen.getByLabelText("Category") as HTMLSelectElement;
}

function typeSearch(value: string) {
  fireEvent.change(searchInput(), { target: { value } });
  act(() => {
    vi.advanceTimersByTime(300);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.state.results = [];
  mocks.state.status = "Exhausted";
  mocks.state.throwError = false;
  mocks.state.catalog = null;
  mocks.loadMore.mockReset();
  mocks.usePaginatedQuery.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ServiceDiscoveryPage", () => {
  it("browses with no filters and shows the loading state for the first page", () => {
    mocks.state.status = "LoadingFirstPage";
    render(<ServiceDiscoveryPage />);

    expect(mocks.usePaginatedQuery).toHaveBeenCalledWith(
      "listPublishedListings",
      {},
      {
        initialNumItems: 12,
      },
    );
    expect(screen.getByRole("status").textContent).toContain("Loading services");
    expect(screen.getByRole("link", { name: "Browse jobs" }).getAttribute("href")).toBe(
      "/marketplace",
    );
  });

  it("sends the trimmed search after the debounce and drops whitespace-only input", () => {
    render(<ServiceDiscoveryPage />);

    fireEvent.change(searchInput(), { target: { value: "  Logo design " } });
    expect(lastArgs()).toEqual({});
    act(() => {
      vi.advanceTimersByTime(300);
    });
    expect(lastArgs()).toEqual({ search: "Logo design" });

    typeSearch("   ");
    expect(lastArgs()).toEqual({});
  });

  it("sends the category alone and together with a search", () => {
    render(<ServiceDiscoveryPage />);

    fireEvent.change(categorySelect(), { target: { value: "writing" } });
    expect(lastArgs()).toEqual({ category: "writing" });

    typeSearch("blog");
    expect(lastArgs()).toEqual({ search: "blog", category: "writing" });
  });

  it("links each result to its detail page with category and published date", () => {
    mocks.state.results = [row("listing-1", "Brand identity package")];
    render(<ServiceDiscoveryPage />);

    const list = screen.getByRole("list", { name: "Services" });
    const link = within(list).getByRole("link", { name: "Brand identity package" });
    expect(link.getAttribute("href")).toBe("/marketplace/services/listing-1");
    expect(within(list).getByText("Design")).toBeTruthy();
    expect(within(list).getByText("Dec 10, 2026")).toBeTruthy();
    expect(screen.getByText("1 service shown")).toBeTruthy();
  });

  it("omits the published date when it is missing", () => {
    mocks.state.results = [row("listing-2", "Copy editing", { publishedAt: undefined })];
    render(<ServiceDiscoveryPage />);
    expect(screen.queryByText(/Published/)).toBeNull();
  });

  it("shows the filtered empty state and clears every filter", () => {
    render(<ServiceDiscoveryPage />);
    fireEvent.change(categorySelect(), { target: { value: "marketing" } });
    typeSearch("seo");

    expect(screen.getByText("No Services Match These Filters")).toBeTruthy();
    const clearButtons = screen.getAllByRole("button", { name: "Clear Filters" });
    fireEvent.click(clearButtons[clearButtons.length - 1]!);

    expect(searchInput().value).toBe("");
    expect(categorySelect().value).toBe("all");
    expect(lastArgs()).toEqual({});
    expect(screen.getByText("No Services Published Yet")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Clear Filters" })).toBeNull();
  });

  it("shows the unfiltered empty state when nothing is published", () => {
    render(<ServiceDiscoveryPage />);
    expect(screen.getByText("No Services Published Yet")).toBeTruthy();
    expect(screen.queryByText("No Services Match These Filters")).toBeNull();
  });

  it("loads the next page and disables the button while it loads", () => {
    mocks.state.results = [row("listing-1", "Brand identity package")];
    mocks.state.status = "CanLoadMore";
    const { rerender } = render(<ServiceDiscoveryPage />);

    fireEvent.click(screen.getByRole("button", { name: "Load more services" }));
    expect(mocks.loadMore).toHaveBeenCalledWith(12);

    mocks.state.status = "LoadingMore";
    rerender(<ServiceDiscoveryPage />);
    const button = screen.getByRole("button", { name: "Load more services" });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    expect(button.getAttribute("aria-busy")).toBe("true");
  });

  it("recovers from a failed query with Retry while the filters stay usable", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.state.throwError = true;
    render(<ServiceDiscoveryPage />);

    expect(screen.getByRole("alert").textContent).toContain(
      "Could not load services. Check your connection and try again.",
    );
    fireEvent.change(searchInput(), { target: { value: "logo" } });
    expect(searchInput().value).toBe("logo");
    expect(categorySelect().disabled).toBe(false);

    mocks.state.throwError = false;
    mocks.state.results = [row("listing-1", "Logo design")];
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("link", { name: "Logo design" })).toBeTruthy();
    consoleError.mockRestore();
  });
});

describe("ServiceDiscoveryPage regressions (C18)", () => {
  const CATALOG = [
    row("listing-1", "Logo design", { category: "design" }),
    row("listing-2", "Brand book", { category: "design" }),
    row("listing-3", "Logo API integration", { category: "development" }),
    row("listing-4", "Blog writing", { category: "writing" }),
  ];
  const ALL_TITLES = CATALOG.map((listing) => listing.title);

  function renderedTitles() {
    const list = screen.queryByRole("list", { name: "Services" });
    if (!list) return [];
    return within(list)
      .getAllByRole("link")
      .map((link) => link.textContent);
  }

  function headerClearButtons() {
    return screen.queryAllByRole("button", { name: "Clear Filters" });
  }

  beforeEach(() => {
    mocks.state.catalog = CATALOG;
  });

  it("narrows the rendered results by search and category together", () => {
    render(<ServiceDiscoveryPage />);
    expect(renderedTitles()).toEqual(ALL_TITLES);

    fireEvent.change(categorySelect(), { target: { value: "design" } });
    expect(renderedTitles()).toEqual(["Logo design", "Brand book"]);
    expect(screen.getByText("2 services shown")).toBeTruthy();

    typeSearch("logo");
    expect(lastArgs()).toEqual({ search: "logo", category: "design" });
    expect(renderedTitles()).toEqual(["Logo design"]);
    expect(screen.getByText("1 service shown")).toBeTruthy();

    fireEvent.change(categorySelect(), { target: { value: "all" } });
    expect(lastArgs()).toEqual({ search: "logo" });
    expect(renderedTitles()).toEqual(["Logo design", "Logo API integration"]);
    expect(screen.getByText("2 services shown")).toBeTruthy();
  });

  it("resets every filter from the header Clear Filters while results are showing", () => {
    render(<ServiceDiscoveryPage />);
    fireEvent.change(categorySelect(), { target: { value: "design" } });
    typeSearch("logo");
    expect(renderedTitles()).toEqual(["Logo design"]);

    const buttons = headerClearButtons();
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]!);

    expect(lastArgs()).toEqual({});
    expect(searchInput().value).toBe("");
    expect(categorySelect().value).toBe("all");
    expect(renderedTitles()).toEqual(ALL_TITLES);
    expect(screen.getByText("4 services shown")).toBeTruthy();
    expect(headerClearButtons()).toHaveLength(0);
  });

  it("cancels a pending search when filters are cleared before the debounce fires", () => {
    render(<ServiceDiscoveryPage />);
    fireEvent.change(searchInput(), { target: { value: "logo" } });
    expect(headerClearButtons()).toHaveLength(1);

    fireEvent.click(headerClearButtons()[0]!);
    act(() => {
      vi.advanceTimersByTime(300);
    });

    expect(lastArgs()).toEqual({});
    expect(
      mocks.usePaginatedQuery.mock.calls.some(
        ([, args]) => (args as Record<string, unknown>).search !== undefined,
      ),
    ).toBe(false);
    expect(searchInput().value).toBe("");
    expect(renderedTitles()).toEqual(ALL_TITLES);
    expect(headerClearButtons()).toHaveLength(0);
  });

  it("does not treat a whitespace-only search as a filter", () => {
    mocks.state.catalog = [];
    render(<ServiceDiscoveryPage />);

    typeSearch("   ");
    expect(lastArgs()).toEqual({});
    expect(headerClearButtons()).toHaveLength(0);
    expect(screen.getByText("No Services Published Yet")).toBeTruthy();
    expect(screen.queryByText("No Services Match These Filters")).toBeNull();
  });

  it("shows the filtered empty state for a search-only or category-only miss", () => {
    render(<ServiceDiscoveryPage />);

    typeSearch("zzz");
    expect(lastArgs()).toEqual({ search: "zzz" });
    expect(screen.getByText("No Services Match These Filters")).toBeTruthy();
    expect(screen.queryByText("No Services Published Yet")).toBeNull();

    // Header button plus the empty-state action; use the empty-state one.
    const buttons = headerClearButtons();
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]!);
    expect(lastArgs()).toEqual({});
    expect(searchInput().value).toBe("");
    expect(renderedTitles()).toEqual(ALL_TITLES);

    fireEvent.change(categorySelect(), { target: { value: "other" } });
    expect(lastArgs()).toEqual({ category: "other" });
    expect(screen.getByText("No Services Match These Filters")).toBeTruthy();
    expect(renderedTitles()).toEqual([]);
  });

  it("clears a load error when a filter changes, without Retry", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.state.throwError = true;
    render(<ServiceDiscoveryPage />);
    expect(screen.getByRole("alert").textContent).toContain("Could not load services.");

    mocks.state.throwError = false;
    fireEvent.change(categorySelect(), { target: { value: "design" } });

    expect(screen.queryByRole("alert")).toBeNull();
    expect(lastArgs()).toEqual({ category: "design" });
    expect(renderedTitles()).toEqual(["Logo design", "Brand book"]);
    consoleError.mockRestore();
  });
});
