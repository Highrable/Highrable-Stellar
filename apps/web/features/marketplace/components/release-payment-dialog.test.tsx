// @vitest-environment jsdom

import { ReleasePaymentDialog } from "@/features/marketplace/components/release-payment-dialog";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  // App components rely on the automatic JSX runtime; vitest here uses the classic one.
  vi.stubGlobal("React", React);
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: true,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    onchange: null,
    dispatchEvent: vi.fn(),
  }));
});

afterEach(cleanup);

function Harness({
  onConfirm,
  failWith,
}: {
  onConfirm: (input: { rating: number; reviewText: string }) => Promise<boolean>;
  failWith?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  return (
    <ReleasePaymentDialog
      isOpen
      isSubmitting={false}
      jobTitle="Logo"
      freelancerWallet="GABCDEFGHIJKLMNOPQRSTUVWXYZ"
      freelancerName="Maya"
      amount={250}
      asset="USDC"
      errorMessage={error}
      onOpenChange={() => {}}
      onConfirm={async (input) => {
        const ok = await onConfirm(input);
        if (!ok && failWith) setError(failWith);
        return ok;
      }}
    />
  );
}

describe("ReleasePaymentDialog", () => {
  it("sends the chosen rating and feedback, then shows Payment Released", async () => {
    const onConfirm = vi.fn(async () => true);
    render(<Harness onConfirm={onConfirm} />);
    expect(screen.getByText("Release Payment to Maya?")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("4 stars, Very Good"));
    fireEvent.change(screen.getByPlaceholderText("What was it like working with Maya?"), {
      target: { value: "Great work" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Release Payment" }));
    });
    expect(onConfirm).toHaveBeenCalledWith({ rating: 4, reviewText: "Great work" });
    expect(screen.getAllByText("Payment Released").length).toBeGreaterThan(0);
  });

  it("offers Try Again after a declined approval", async () => {
    render(<Harness onConfirm={async () => false} failWith="Wallet signing was rejected." />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Release Payment" }));
    });
    expect(screen.getByText("Declined in Your Wallet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
  });

  it("offers Check Status, never a resend, when Stellar hasn't confirmed", async () => {
    render(
      <Harness
        onConfirm={async () => false}
        failWith="Stellar RPC timed out while confirming the transaction. Check the explorer before retrying."
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Release Payment" }));
    });
    expect(screen.getByRole("button", { name: "Check Status" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Release Payment|Try Again/ })).toBeNull();
  });
});
