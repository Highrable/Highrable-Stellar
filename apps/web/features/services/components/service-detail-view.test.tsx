// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ServiceDetailView, type TServiceDetailState } from "./service-detail-view";

// Vitest uses classic JSX for the shared avatar and empty state.
beforeEach(() => {
  vi.stubGlobal("React", React);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const service = {
  kind: "ready",
  title: "Accessible landing page design",
  categoryLabel: "Design",
  description: "Includes two layouts.\n<strong>One revision</strong>",
  freelancer: { displayName: "Mia Reyes" },
} satisfies TServiceDetailState;

describe("ServiceDetailView", () => {
  it("shows the public details, literal description and initials without requiring an action", () => {
    render(<ServiceDetailView state={service} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(service.title);
    expect(screen.getByText(service.categoryLabel)).toBeTruthy();
    expect(screen.getByText(/Includes two layouts/).textContent).toBe(service.description);
    expect(screen.getByText(service.freelancer.displayName)).toBeTruthy();
    expect(screen.getByText("MR")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("removes the previous service and request action while loading and when unavailable", () => {
    const view = (state: TServiceDetailState) => (
      <ServiceDetailView
        state={state}
        requestSlot={<button type="button">Request this service</button>}
      />
    );
    const { rerender } = render(view(service));
    expect(screen.getByRole("button", { name: "Request this service" })).toBeTruthy();

    rerender(view({ kind: "loading" }));
    expect(screen.getByRole("status").textContent).toBe("Loading service...");
    expect(screen.queryByText(service.title)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();

    rerender(view({ kind: "unavailable" }));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Service Unavailable");
    expect(screen.queryByText(service.freelancer.displayName)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
