// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ServiceInquiryView, type TServiceInquiryState } from "./service-inquiry-view";

const inquiry = {
  kind: "ready",
  role: "client",
  listingTitle: "Design a responsive storefront",
  status: "open",
  discussion: null,
} satisfies TServiceInquiryState;

beforeEach(() => {
  vi.stubGlobal("React", React);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ServiceInquiryView", () => {
  it("shows the client’s listing context and announces an empty discussion", () => {
    render(<ServiceInquiryView state={inquiry} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(inquiry.listingTitle);
    expect(screen.getByText("You’re the client")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("No Messages Yet");
  });

  it.each([
    ["open", "Open"],
    ["offer_sent", "Offer Sent"],
    ["accepted", "Accepted"],
    ["closed", "Closed"],
  ] as const)("shows the freelancer’s history for %s", (status, label) => {
    render(
      <ServiceInquiryView
        state={{
          ...inquiry,
          role: "freelancer",
          status,
          discussion: <p>Can we discuss the timeline?</p>,
        }}
      />,
    );
    expect(screen.getByText("You’re the freelancer")).toBeTruthy();
    expect(screen.getByText(label).textContent).toContain("Inquiry status");
    expect(screen.getByRole("region", { name: "Messages" }).textContent).toBe(
      "Can we discuss the timeline?",
    );
    expect(screen.queryByText("No Messages Yet")).toBeNull();
  });

  it("clears private content while loading and uses one generic unavailable response", () => {
    const view = render(
      <ServiceInquiryView state={{ ...inquiry, discussion: "Private message" }} />,
    );
    view.rerender(<ServiceInquiryView state={{ kind: "loading" }} />);
    expect(screen.getByRole("status").textContent).toContain("Loading private discussion");
    expect(screen.queryByText(inquiry.listingTitle)).toBeNull();
    expect(screen.queryByText("Private message")).toBeNull();

    view.rerender(<ServiceInquiryView state={{ kind: "unavailable" }} />);
    expect(screen.getByRole("status").textContent).toContain("Discussion Unavailable");
    expect(screen.queryByText(inquiry.listingTitle)).toBeNull();
    expect(screen.queryByText("You’re the client")).toBeNull();
    expect(screen.queryByText("Private message")).toBeNull();
  });

  it("announces a recoverable failure and retries only on request", () => {
    const onRetry = vi.fn();
    render(<ServiceInquiryView state={{ kind: "error", onRetry }} />);
    expect(screen.getByRole("alert").textContent).toContain("couldn’t load");
    expect(onRetry).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
