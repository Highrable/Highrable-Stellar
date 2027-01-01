// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const USDC = `C${"A".repeat(55)}`;
const XLM = `C${"B".repeat(55)}`;

const runtime = vi.hoisted(() => ({
  env: {
    NEXT_PUBLIC_STELLAR_NETWORK: "testnet",
    NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
    NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID: `C${"A".repeat(55)}` as string | undefined,
    NEXT_PUBLIC_STABLECOIN_DECIMALS: 7,
    NEXT_PUBLIC_STABLECOIN_SYMBOL: "USDC",
    NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID: undefined as string | undefined,
  },
}));

vi.mock("@/core/config/env", () => ({ env: runtime.env }));

import * as paymentAssets from "@/core/stellar/payment-assets";
import { toDatetimeLocalValue } from "@/features/deadlines/lib";

import { ServiceOfferForm, type IServiceOfferFormProps } from "./service-offer-form";

const NOW = Date.UTC(2027, 0, 4, 12, 0);
const DEADLINE = NOW + 60 * 60_000;
const SCOPE = "Review <b>all</b> contracts\nand report";

const VALID = {
  scope: SCOPE,
  deliverables: "A PDF report",
  amount: "250.50",
  deadlineAt: toDatetimeLocalValue(DEADLINE),
  reviewWindowDays: "7",
};

const LABELS = [
  "Scope",
  "Deliverables",
  "Amount",
  "Payment Asset",
  "Delivery Deadline",
  "Review Window (Days)",
];

function renderForm(props: Partial<IServiceOfferFormProps> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(true);
  const view = render(<ServiceOfferForm onSubmit={onSubmit} initialValues={VALID} {...props} />);
  return { onSubmit, ...view };
}

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const valueOf = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;
const change = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function expectFieldError(label: string, message: string) {
  const control = screen.getByLabelText(label);
  expect(control.getAttribute("aria-invalid")).toBe("true");
  const description = document.getElementById(control.getAttribute("aria-describedby")!);
  expect(description?.textContent).toContain(message);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  runtime.env.NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID = undefined;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("ServiceOfferForm", () => {
  it("labels every control and tells screen readers the chosen deadline", () => {
    renderForm();
    for (const label of LABELS) expect(screen.getByLabelText(label)).toBeTruthy();
    const picker = screen.getByLabelText("Delivery Deadline");
    const hint = document.getElementById(picker.getAttribute("aria-describedby")!);
    expect(hint?.textContent).toMatch(/Selected: Jan \d, 2027/);
  });

  it("previews every term as plain text and focuses the preview heading", () => {
    const { onSubmit, container } = renderForm();
    expect(screen.queryByRole("button", { name: "Send Offer" })).toBeNull();
    fireEvent.click(button("Preview Offer"));

    const terms = [...container.querySelectorAll("dt")].map((term) => term.textContent);
    expect(terms).toEqual([
      "Scope",
      "Deliverables",
      "Amount",
      "Payment Asset",
      "Delivery Deadline",
      "Review Window",
    ]);
    const details = [...container.querySelectorAll("dd")].map((detail) => detail.textContent);
    expect(details[0]).toBe(SCOPE);
    expect(container.querySelector("dd b")).toBeNull();
    expect(details[1]).toBe("A PDF report");
    expect(details[2]).toBe("250.5 USDC");
    expect(details[3]).toContain("USDC");
    expect(details[4]!.replace(/\s/g, " ")).toContain("Jan 4, 2027, 1:00 PM UTC");
    expect(details[5]).toBe("7 days");

    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Review Your Offer" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows an error on every empty field and focuses the first", () => {
    const { onSubmit } = renderForm({ initialValues: { assetContractId: "" } });
    fireEvent.click(button("Preview Offer"));

    expectFieldError("Scope", "Enter the scope.");
    expectFieldError("Deliverables", "Enter the deliverables.");
    expectFieldError("Amount", "Enter an amount above 0.");
    expectFieldError("Payment Asset", "Choose a supported payment asset.");
    expectFieldError("Delivery Deadline", "Deadline is required.");
    expectFieldError("Review Window (Days)", "Enter a whole number of days from 1 to 30.");
    expect(document.activeElement).toBe(screen.getByLabelText("Scope"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it.each([
    ["Scope", { scope: "  " }, "Enter the scope."],
    ["Amount", { amount: "-5" }, "Enter an amount above 0"],
    ["Delivery Deadline", { deadlineAt: toDatetimeLocalValue(NOW - 60_000) }, "in the future"],
    ["Review Window (Days)", { reviewWindowDays: "1.5" }, "whole number of days"],
  ])("focuses an invalid %s and keeps all input", (label, overrides, message) => {
    const values = { ...VALID, ...overrides };
    renderForm({ initialValues: values });
    fireEvent.click(button("Preview Offer"));

    expectFieldError(label, message);
    expect(document.activeElement).toBe(screen.getByLabelText(label));
    expect(valueOf("Scope")).toBe(values.scope);
    expect(valueOf("Deliverables")).toBe(values.deliverables);
    expect(valueOf("Amount")).toBe(values.amount);
    expect(valueOf("Payment Asset")).toBe(USDC);
    expect(valueOf("Review Window (Days)")).toBe(values.reviewWindowDays);
    expect(screen.getByLabelText("Delivery Deadline").textContent).toContain("2027");
  });

  it("checks a field on blur and clears its error while typing", () => {
    renderForm();
    change("Amount", "abc");
    fireEvent.blur(screen.getByLabelText("Amount"));
    expectFieldError("Amount", "Enter an amount above 0");
    change("Amount", "12");
    expect(screen.getByLabelText("Amount").getAttribute("aria-invalid")).toBeNull();
  });

  it("returns to the form with the typed input on Edit Terms", () => {
    renderForm();
    fireEvent.click(button("Preview Offer"));
    fireEvent.click(button("Edit Terms"));
    expect(document.activeElement).toBe(screen.getByLabelText("Scope"));
    expect(valueOf("Scope")).toBe(SCOPE);
    expect(valueOf("Amount")).toBe("250.50");
  });

  it("returns to the form when the deadline expires during preview", () => {
    const { onSubmit } = renderForm();
    fireEvent.click(button("Preview Offer"));
    vi.setSystemTime(DEADLINE - 10 * 60_000);
    fireEvent.click(button("Send Offer"));

    expectFieldError("Delivery Deadline", "at least 30 minutes");
    expect(document.activeElement).toBe(screen.getByLabelText("Delivery Deadline"));
    expect(valueOf("Scope")).toBe(SCOPE);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("lists only configured assets", () => {
    renderForm();
    const names = () => screen.getAllByRole("option").map((option) => option.textContent);
    expect(names()).toEqual(["Choose an asset", "USDC"]);

    cleanup();
    runtime.env.NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID = XLM;
    renderForm();
    expect(names()).toEqual(["Choose an asset", "USDC", "XLM"]);
  });

  it("explains a missing asset and blocks the preview", () => {
    vi.spyOn(paymentAssets, "getConfiguredEscrowAssets").mockReturnValue([]);
    renderForm();
    expect(screen.getByRole("status").textContent).toContain("No payment asset is set up");
    expect(button("Preview Offer").disabled).toBe(true);
    fireEvent.submit(button("Preview Offer").form!);
    expect(screen.queryByRole("button", { name: "Send Offer" })).toBeNull();
  });

  it("sends the sanitized terms once while the first send is pending", async () => {
    let finish = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    renderForm({ onSubmit });
    fireEvent.click(button("Preview Offer"));
    const send = button("Send Offer");
    act(() => {
      send.click();
      send.click();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({
      scope: SCOPE,
      deliverables: "A PDF report",
      amount: "250.5",
      assetContractId: USDC,
      deadlineAt: DEADLINE,
      reviewWindowDays: 7,
    });
    expect(send.disabled).toBe(true);
    expect(send.getAttribute("aria-busy")).toBe("true");
    await act(async () => finish());
    expect(send.disabled).toBe(false);
  });

  it("locks the preview while the parent reports a pending submit", () => {
    const { rerender, onSubmit } = renderForm();
    fireEvent.click(button("Preview Offer"));
    rerender(<ServiceOfferForm onSubmit={onSubmit} isSubmitting />);
    expect(button("Send Offer").disabled).toBe(true);
    expect(button("Edit Terms").disabled).toBe(true);
  });

  it("shows a submit error and keeps the terms", () => {
    const { rerender, onSubmit } = renderForm();
    fireEvent.click(button("Preview Offer"));
    rerender(<ServiceOfferForm onSubmit={onSubmit} submitError="Couldn't send your offer." />);
    expect(screen.getByRole("alert").textContent).toContain("Couldn't send your offer.");
    expect(screen.getByText("250.5 USDC")).toBeTruthy();
    fireEvent.click(button("Edit Terms"));
    expect(valueOf("Scope")).toBe(SCOPE);
  });
});
