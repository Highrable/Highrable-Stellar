// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
  // Render the confirm dialog as the desktop Radix dialog.
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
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

  describe("closing the discussion", () => {
    function deferred() {
      let resolve!: () => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<void>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    }
    const statusText = () => screen.getByText(/Inquiry status/).parentElement?.textContent;
    const confirmButton = () => screen.getByRole("button", { name: /Close Discussion|Closing…/ });

    it.each(["offer_sent", "accepted", "closed"] as const)(
      "hides the close action for %s",
      (status) => {
        render(<ServiceInquiryView state={{ ...inquiry, status, onClose: vi.fn() }} />);
        expect(screen.queryByRole("button", { name: "Close discussion" })).toBeNull();
      },
    );

    it("needs both an open inquiry and a close handler", () => {
      const view = render(<ServiceInquiryView state={inquiry} />);
      expect(screen.queryByRole("button", { name: "Close discussion" })).toBeNull();
      view.rerender(<ServiceInquiryView state={{ ...inquiry, onClose: vi.fn() }} />);
      expect(screen.getByRole("button", { name: "Close discussion" })).toBeTruthy();
    });

    it("confirms before closing and can be cancelled", async () => {
      const onClose = vi.fn(() => Promise.resolve());
      render(<ServiceInquiryView state={{ ...inquiry, onClose }} />);
      fireEvent.click(screen.getByRole("button", { name: "Close discussion" }));
      const dialog = await screen.findByRole("dialog");
      expect(dialog.textContent).toContain("Close This Discussion?");
      expect(dialog.textContent).toContain("keep the message history");
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(onClose).not.toHaveBeenCalled();
    });

    it("shows pending, ignores a double confirm and keeps Open until confirmed", async () => {
      const pending = deferred();
      const onClose = vi.fn(() => pending.promise);
      const state = { ...inquiry, onClose };
      const view = render(<ServiceInquiryView state={state} />);
      fireEvent.click(screen.getByRole("button", { name: "Close discussion" }));
      fireEvent.click(await screen.findByRole("button", { name: "Close Discussion" }));
      fireEvent.click(confirmButton());
      expect(onClose).toHaveBeenCalledOnce();
      expect(confirmButton().textContent).toContain("Closing…");
      expect(confirmButton().hasAttribute("disabled")).toBe(true);
      expect(statusText()).toContain("Open");
      await act(async () => pending.resolve());
      // The parent applies the confirmed status; the action and dialog go away.
      view.rerender(<ServiceInquiryView state={{ ...state, status: "closed" }} />);
      expect(statusText()).toContain("Closed");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(screen.queryByRole("button", { name: "Close discussion" })).toBeNull();
      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1 })),
      );
    });

    it("shows a recoverable error without backend text and retries", async () => {
      const onClose = vi
        .fn<() => Promise<void>>()
        .mockRejectedValueOnce(new Error("sensitive backend detail"))
        .mockReturnValueOnce(new Promise(() => {}));
      render(<ServiceInquiryView state={{ ...inquiry, onClose }} />);
      fireEvent.click(screen.getByRole("button", { name: "Close discussion" }));
      fireEvent.click(await screen.findByRole("button", { name: "Close Discussion" }));
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toContain("We couldn’t close the discussion.");
      expect(screen.queryByText(/sensitive/)).toBeNull();
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(statusText()).toContain("Open");
      fireEvent.click(confirmButton());
      expect(onClose).toHaveBeenCalledTimes(2);
      expect(screen.queryByRole("alert")).toBeNull();
    });
  });
});

describe("private offer panel", () => {
  const terms = {
    scope: "Design a storefront",
    deliverables: "Three mockups",
    amount: "12.50",
    assetSymbol: "USDC",
    assetContractId: "fixture-contract",
    deadlineUtc: "2027-01-05 12:00",
    reviewWindowHours: 48,
  };
  it.each(["client", "freelancer"] as const)(
    "shows current terms and history for the %s",
    (role) => {
      render(
        <ServiceInquiryView
          state={{
            ...inquiry,
            role,
            offer: {
              kind: "ready",
              versions: [
                { ...terms, version: 1, status: "superseded" },
                { ...terms, version: 2, status: "declined" },
                { ...terms, version: 3, status: "accepted" },
              ],
            },
          }}
        />,
      );
      expect(screen.getByRole("heading", { name: /Current version 3.*accepted/i })).toBeTruthy();
      expect(screen.getByText("declined").closest("summary")?.textContent).toContain("Version 2");
      expect(screen.getByText("superseded").closest("summary")?.textContent).toContain("Version 1");
      expect(screen.getAllByText("12.50 USDC")).toHaveLength(3);
    },
  );
  it("keeps chat visible across loading, failure, retry and empty results", () => {
    const base = { ...inquiry, discussion: <p>Existing message</p> };
    const onRetry = vi.fn();
    const { rerender } = render(
      <ServiceInquiryView state={{ ...base, offer: { kind: "loading" } }} />,
    );
    expect(screen.getByText("Loading offer terms…")).toBeTruthy();
    rerender(<ServiceInquiryView state={{ ...base, offer: { kind: "error", onRetry } }} />);
    fireEvent.click(screen.getByRole("button", { name: "Retry offer" }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.getByText("Existing message")).toBeTruthy();
    rerender(<ServiceInquiryView state={{ ...base, offer: { kind: "ready", versions: [] } }} />);
    expect(screen.getByText("No offer yet.")).toBeTruthy();
    expect(screen.getByText("Existing message")).toBeTruthy();
  });
});
