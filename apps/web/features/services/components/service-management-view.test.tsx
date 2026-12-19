// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/core/wallet/components/wallet-connect-trigger", () => ({
  WalletConnectTrigger: () => <button type="button">Connect wallet</button>,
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

import { ServiceManagementView, type TServiceListingId } from "./service-management-view";

const listingId = (value: string) => value as TServiceListingId;

afterEach(() => {
  cleanup();
});

describe("ServiceManagementView", () => {
  it("announces the loading state", async () => {
    render(<ServiceManagementView state={{ kind: "loading" }} />);
    expect(screen.getByRole("status").textContent).toBe("Loading your services");
    await waitFor(() => expect(screen.getByRole("heading", { name: "My Services" })).toBeTruthy());
  });

  it("shows the empty state with a Create Service action", () => {
    const onCreate = vi.fn();
    render(<ServiceManagementView state={{ kind: "ready", listings: [] }} onCreate={onCreate} />);
    expect(screen.getByRole("heading", { name: "No Services Yet" })).toBeTruthy();
    const createButtons = screen.getAllByRole("button", { name: "Create Service" });
    expect(createButtons.length).toBe(2);
    fireEvent.click(createButtons[1]!);
    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("lists rows with category, status and an edit action", () => {
    const onEdit = vi.fn();
    render(
      <ServiceManagementView
        onEdit={onEdit}
        state={{
          kind: "ready",
          listings: [
            {
              _id: listingId("listing-1"),
              title: "Soroban contract review",
              category: "development",
              status: "draft",
              updatedAt: Date.UTC(2026, 11, 10, 12),
            },
            {
              _id: listingId("listing-2"),
              title: "Brand design",
              category: "design",
              status: "published",
              updatedAt: Date.UTC(2026, 11, 12, 12),
              publishedAt: Date.UTC(2026, 11, 12, 12),
            },
          ],
        }}
      />,
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText("Published")).toBeTruthy();
    expect(screen.getByText("Development")).toBeTruthy();
    expect(screen.getByText("Dec 10, 2026")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit Brand design" }));
    expect(onEdit).toHaveBeenCalledWith("listing-2");
  });

  it("offers Load more under the list and a retry when a page fails", () => {
    const onLoadMore = vi.fn();
    const listings = [
      {
        _id: listingId("listing-1"),
        title: "Soroban contract review",
        category: "development" as const,
        status: "draft" as const,
        updatedAt: Date.UTC(2026, 11, 10, 12),
      },
    ];
    const { rerender } = render(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        pagination={{ canLoadMore: true, isLoadingMore: false, onLoadMore }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);

    rerender(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        pagination={{ canLoadMore: true, isLoadingMore: true, onLoadMore }}
      />,
    );
    const busy = screen.getByRole("button", { name: "Load more" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    expect((busy as HTMLButtonElement).disabled).toBe(true);

    rerender(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        pagination={{
          canLoadMore: true,
          isLoadingMore: false,
          loadMoreError: "The network is unavailable.",
          onLoadMore,
        }}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain("The network is unavailable.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onLoadMore).toHaveBeenCalledTimes(2);

    rerender(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        pagination={{ canLoadMore: false, isLoadingMore: false, onLoadMore }}
      />,
    );
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("shows an error with a Retry action", () => {
    const onRetry = vi.fn();
    render(
      <ServiceManagementView
        state={{ kind: "error", message: "The network is unavailable.", onRetry }}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain("The network is unavailable.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("asks a signed-out visitor to connect", () => {
    render(<ServiceManagementView state={{ kind: "signed-out" }} />);
    expect(screen.getByRole("heading", { name: "Manage Your Services" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "My Services" })).toBeNull();
  });

  it("renders the editor slot and the session status while verifying", () => {
    render(
      <ServiceManagementView
        state={{ kind: "verifying", sessionStatus: <span>Sign the session message</span> }}
        editor={<p>Editor goes here</p>}
      />,
    );
    expect(screen.getByText("Sign the session message")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Service editor" }).textContent).toBe(
      "Editor goes here",
    );
  });
});

describe("ServiceManagementView publication controls", () => {
  const listings = [
    {
      _id: listingId("listing-1"),
      title: "Soroban contract review",
      category: "development" as const,
      status: "draft" as const,
      updatedAt: Date.UTC(2026, 11, 10, 12),
    },
    {
      _id: listingId("listing-2"),
      title: "Brand design",
      category: "design" as const,
      status: "published" as const,
      updatedAt: Date.UTC(2026, 11, 12, 12),
      publishedAt: Date.UTC(2026, 11, 12, 12),
    },
  ];

  it("offers Publish on drafts and Unpublish on published rows", () => {
    const onPublish = vi.fn();
    const onUnpublish = vi.fn();
    render(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        onPublish={onPublish}
        onUnpublish={onUnpublish}
      />,
    );
    expect(screen.queryByRole("button", { name: "Unpublish Soroban contract review" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Publish Brand design" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Publish Soroban contract review" }));
    expect(onPublish).toHaveBeenCalledWith("listing-1");
    fireEvent.click(screen.getByRole("button", { name: "Unpublish Brand design" }));
    expect(onUnpublish).toHaveBeenCalledWith("listing-2");
  });

  it("disables every publication button while one call is pending", () => {
    render(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        onPublish={vi.fn()}
        onUnpublish={vi.fn()}
        pendingPublication={{ listingId: listingId("listing-1"), action: "publish" }}
      />,
    );
    const pending = screen.getByRole("button", { name: "Publish Soroban contract review" });
    const other = screen.getByRole("button", { name: "Unpublish Brand design" });
    expect(pending.getAttribute("aria-busy")).toBe("true");
    expect((pending as HTMLButtonElement).disabled).toBe(true);
    expect(other.getAttribute("aria-busy")).toBeNull();
    expect((other as HTMLButtonElement).disabled).toBe(true);
  });

  it("disables publication buttons while a save is running", () => {
    render(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        onPublish={vi.fn()}
        publicationDisabled
      />,
    );
    const publish = screen.getByRole("button", { name: "Publish Soroban contract review" });
    expect((publish as HTMLButtonElement).disabled).toBe(true);
  });

  it("links only published rows when a published href is available", () => {
    const { rerender } = render(<ServiceManagementView state={{ kind: "ready", listings }} />);
    expect(screen.queryByRole("link")).toBeNull();

    rerender(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        getPublishedHref={(id) => `/marketplace/services/${id}`}
      />,
    );
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("aria-label")).toBe("View Brand design");
    expect(links[0]!.getAttribute("href")).toBe("/marketplace/services/listing-2");
  });

  it("shows a publication error with an Edit service action", () => {
    const onEdit = vi.fn();
    render(
      <ServiceManagementView
        state={{ kind: "ready", listings }}
        publicationError={{
          listingId: listingId("listing-1"),
          message: "Description must be 20 to 2,000 characters.",
          onEdit,
        }}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Description must be 20 to 2,000 characters.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit service" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
