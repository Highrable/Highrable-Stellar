// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ServiceInquiryView, type TServiceInquiryState } from "./service-inquiry-view";

import type { TDecideServiceOffer } from "./service-offer-decision-actions";
import type { OfferVersion } from "./service-offer-version-terms";

const oldVersion: OfferVersion = {
  version: 1,
  status: "superseded",
  scope: "Old scope",
  deliverables: "One old mockup",
  amount: "99.75",
  assetSymbol: "XLM",
  assetContractId: "old-contract",
  deadlineUtc: "2027-01-01 09:00",
  reviewWindowHours: 24,
};
const currentVersion: OfferVersion = {
  version: 2,
  status: "proposed",
  scope: "Design a storefront",
  deliverables: "Three mockups",
  amount: "12.50",
  assetSymbol: "USDC",
  assetContractId: "current-contract",
  deadlineUtc: "2027-01-05 12:00",
  reviewWindowHours: 48,
};
const revision: OfferVersion = { ...currentVersion, version: 3, amount: "15.00" };

type TReadyState = Extract<TServiceInquiryState, { kind: "ready" }>;

function readyState(
  onDecideOffer: TDecideServiceOffer | undefined,
  versions: readonly OfferVersion[] = [oldVersion, currentVersion],
  overrides: Partial<TReadyState> = {},
): TReadyState {
  return {
    kind: "ready",
    role: "client",
    listingTitle: "Design a responsive storefront",
    status: "offer_sent",
    discussion: <input aria-label="Message" />,
    offer: { kind: "ready", versions },
    onDecideOffer,
    ...overrides,
  };
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

const CASES = [
  {
    decision: "accepted",
    trigger: "Accept offer",
    title: "Accept Version 2 for 12.50 USDC?",
    note: "No payment is made now. This can’t be undone.",
    confirm: "Accept Offer",
    pendingLabel: "Accepting…",
  },
  {
    decision: "declined",
    trigger: "Decline offer",
    title: "Decline Version 2?",
    note: "stays in the history, and the freelancer can send a new offer",
    confirm: "Decline Offer",
    pendingLabel: "Declining…",
  },
] as const;

const trigger = (name: string) => screen.getByRole("button", { name });
const versionHeading = (version: number) =>
  screen.getByRole("heading", { name: new RegExp(`Current version ${version}`) });

/** Focuses first: a real click focuses the button, but fireEvent doesn't. */
async function openDialog(name: string) {
  trigger(name).focus();
  fireEvent.click(trigger(name));
  return screen.findByRole("dialog");
}

function stubViewport(isDesktop: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: isDesktop,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  stubViewport(true);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("private offer decisions", () => {
  it.each(CASES)("shows the exact version and all its terms ($decision)", async (item) => {
    render(<ServiceInquiryView state={readyState(vi.fn())} />);
    const dialog = await openDialog(item.trigger);
    expect(within(dialog).getByRole("heading", { name: item.title })).toBeTruthy();
    expect(dialog.textContent).toContain(item.note);
    const terms = within(dialog).getByRole("group", { name: "Version 2 terms" });
    expect([...terms.querySelectorAll("dd")].map((value) => value.textContent)).toEqual([
      "Design a storefront",
      "Three mockups",
      "12.50 USDC",
      "current-contract",
      "2027-01-05 12:00",
      "48 hours",
    ]);
  });

  it.each(CASES)("cancels without a call and returns focus ($decision)", async (item) => {
    const onDecide = vi.fn(() => Promise.resolve());
    render(<ServiceInquiryView state={readyState(onDecide)} />);

    await openDialog(item.trigger);
    fireEvent.click(trigger("Cancel"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger(item.trigger)));

    const dialog = await openDialog(item.trigger);
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger(item.trigger)));

    expect(onDecide).not.toHaveBeenCalled();
  });

  it.each([
    ["dialog", true],
    ["phone sheet", false],
  ])("starts focus on the terms in the %s", async (_name, isDesktop) => {
    stubViewport(isDesktop);
    render(<ServiceInquiryView state={readyState(vi.fn())} />);
    const dialog = await openDialog("Accept offer");
    const terms = within(dialog).getByRole("group", { name: "Version 2 terms" });
    await waitFor(() => expect(document.activeElement).toBe(terms));
  });

  it.each(CASES)("sends one decision and stays locked while pending ($decision)", async (item) => {
    const pending = deferred();
    const onDecide = vi.fn(() => pending.promise);
    render(<ServiceInquiryView state={readyState(onDecide)} />);
    const dialog = await openDialog(item.trigger);
    const confirm = within(dialog).getByRole("button", { name: item.confirm });
    // Both clicks land before React can disable the button.
    act(() => {
      confirm.click();
      confirm.click();
    });
    expect(onDecide.mock.calls).toEqual([[{ version: 2, decision: item.decision }]]);
    expect(confirm.textContent).toContain(item.pendingLabel);
    expect(confirm.hasAttribute("disabled")).toBe(true);
    expect(trigger("Cancel").hasAttribute("disabled")).toBe(true);
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.getByRole("dialog")).toBe(dialog);

    await act(async () => pending.resolve());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onDecide).toHaveBeenCalledOnce();
  });

  it("keeps the dialog open on failure, hides backend text and retries", async () => {
    const onDecide = vi
      .fn<TDecideServiceOffer>()
      .mockRejectedValueOnce(new Error("sensitive backend detail"))
      .mockResolvedValueOnce(undefined);
    render(<ServiceInquiryView state={readyState(onDecide)} />);
    const dialog = await openDialog("Accept offer");
    fireEvent.click(within(dialog).getByRole("button", { name: "Accept Offer" }));

    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toBe(
      "We couldn’t confirm your decision. Check your connection and try again.",
    );
    expect(document.activeElement).toBe(alert);
    expect(screen.queryByText(/sensitive/)).toBeNull();

    fireEvent.click(within(dialog).getByRole("button", { name: "Accept Offer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onDecide.mock.calls).toEqual([
      [{ version: 2, decision: "accepted" }],
      [{ version: 2, decision: "accepted" }],
    ]);
  });

  it.each([
    ["after", true],
    ["before", false],
  ])(
    "moves focus to the version heading when the status arrives %s the call settles",
    async (_name, settlesFirst) => {
      const pending = deferred();
      const onDecide = vi.fn(() => pending.promise);
      const view = render(<ServiceInquiryView state={readyState(onDecide)} />);
      const dialog = await openDialog("Accept offer");
      fireEvent.click(within(dialog).getByRole("button", { name: "Accept Offer" }));
      if (settlesFirst) {
        await act(async () => pending.resolve());
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      }

      const accepted = { ...currentVersion, status: "accepted" } as const;
      view.rerender(
        <ServiceInquiryView
          state={readyState(onDecide, [oldVersion, accepted], { status: "accepted" })}
        />,
      );
      if (!settlesFirst) await act(async () => pending.resolve());

      await waitFor(() => expect(document.activeElement).toBe(versionHeading(2)));
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("button", { name: "Accept offer" })).toBeNull();
    },
  );

  it("closes the dialog without a call when a new version arrives", async () => {
    const onDecide = vi.fn(() => Promise.resolve());
    const view = render(<ServiceInquiryView state={readyState(onDecide)} />);
    await openDialog("Accept offer");
    view.rerender(
      <ServiceInquiryView
        state={readyState(onDecide, [
          oldVersion,
          { ...currentVersion, status: "superseded" },
          revision,
        ])}
      />,
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(versionHeading(3)));
    expect(onDecide).not.toHaveBeenCalled();

    const dialog = await openDialog("Accept offer");
    expect(within(dialog).getByText("Accept Version 3 for 15.00 USDC?")).toBeTruthy();
  });

  it("leaves focus alone if the client has moved on when the offer changes", async () => {
    const view = render(<ServiceInquiryView state={readyState(vi.fn())} />);
    await openDialog("Accept offer");
    fireEvent.click(trigger("Cancel"));
    await waitFor(() => expect(document.activeElement).toBe(trigger("Accept offer")));
    const message = screen.getByRole("textbox", { name: "Message" });
    message.focus();
    view.rerender(<ServiceInquiryView state={readyState(vi.fn(), [currentVersion, revision])} />);
    expect(versionHeading(3)).toBeTruthy();
    expect(document.activeElement).toBe(message);
  });

  it.each<[string, TReadyState]>([
    ["the freelancer", readyState(vi.fn(), undefined, { role: "freelancer" })],
    ["an open inquiry", readyState(vi.fn(), undefined, { status: "open" })],
    ["an accepted inquiry", readyState(vi.fn(), undefined, { status: "accepted" })],
    ["a closed inquiry", readyState(vi.fn(), undefined, { status: "closed" })],
    ["a superseded version", readyState(vi.fn(), [{ ...currentVersion, status: "superseded" }])],
    ["a declined version", readyState(vi.fn(), [{ ...currentVersion, status: "declined" }])],
    ["an accepted version", readyState(vi.fn(), [{ ...currentVersion, status: "accepted" }])],
    ["a missing handler", readyState(undefined)],
  ])("offers no decision for %s", (_name, state) => {
    render(<ServiceInquiryView state={state} />);
    expect(versionHeading(2)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Accept offer|Decline offer/ })).toBeNull();
  });
});
