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

import { ServiceManagementView } from "./service-management-view";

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
              id: "listing-1",
              title: "Soroban contract review",
              category: "development",
              status: "draft",
              updatedAt: Date.UTC(2026, 11, 10, 12),
            },
            {
              id: "listing-2",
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
