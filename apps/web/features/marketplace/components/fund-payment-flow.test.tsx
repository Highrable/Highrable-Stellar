// @vitest-environment jsdom

import { FundPaymentFlow } from "@/features/marketplace/components/fund-payment-flow";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React, { useState } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TStablecoinReadinessResult } from "@/core/stellar/hooks/use-stablecoin-readiness";

vi.mock("@/core/stellar/components/xlm-to-usdc-top-up-panel", () => ({
  XlmToUsdcTopUpPanel: () => null,
}));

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

const readiness: TStablecoinReadinessResult = {
  symbol: "USDC",
  decimals: 7,
  requiredAmountAtomic: 1n,
  requiredAmountDisplay: "250",
  balanceAtomic: 1n,
  balanceDisplay: "500",
  deficitAtomic: null,
  deficitDisplay: null,
  hasSufficientBalance: true,
  isLoading: false,
  error: null,
  refresh: async () => {},
};

function Harness({
  stage,
  outcome,
  errorText,
  createEscrow,
  fundEscrow,
}: {
  stage: "create" | "lock";
  outcome: boolean;
  errorText?: string;
  createEscrow?: () => Promise<boolean>;
  fundEscrow?: () => Promise<boolean>;
}) {
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    if (!outcome) setError(errorText ?? "Wallet signing was rejected.");
    return outcome;
  };
  return (
    <FundPaymentFlow
      open
      onOpenChange={() => {}}
      stage={stage}
      jobTitle="Logo"
      freelancerName="Maya"
      amount={250}
      assetSymbol="USDC"
      assetKind="stablecoin"
      jobAssetContractId="C"
      walletAddress="G"
      walletType="external_wallet"
      readiness={readiness}
      pendingAction={null}
      progress={null}
      error={error}
      txExplorerUrl={null}
      createEscrow={createEscrow ?? run}
      fundEscrow={fundEscrow ?? run}
    />
  );
}

describe("FundPaymentFlow", () => {
  it("runs only step 1 from the first click", async () => {
    const createEscrow = vi.fn(async () => true);
    const fundEscrow = vi.fn(async () => true);
    render(<Harness stage="create" outcome createEscrow={createEscrow} fundEscrow={fundEscrow} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create Payment Hold" }));
    });
    expect(createEscrow).toHaveBeenCalledTimes(1);
    expect(fundEscrow).not.toHaveBeenCalled();
  });

  it("shows Payment Secured after step 2", async () => {
    render(<Harness stage="lock" outcome />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Lock the Money" }));
    });
    expect(screen.getAllByText("Payment Secured").length).toBeGreaterThan(0);
  });

  it("offers Try Again after a declined approval", async () => {
    render(<Harness stage="create" outcome={false} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Create Payment Hold" }));
    });
    expect(screen.getByText("Declined in Your Wallet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try Again" })).toBeTruthy();
  });

  it("offers Check Status, never Try Again, when Stellar hasn't confirmed", async () => {
    render(
      <Harness
        stage="lock"
        outcome={false}
        errorText="Stellar RPC timed out while confirming the transaction. Check the explorer before retrying."
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Lock the Money" }));
    });
    expect(screen.getByRole("button", { name: "Check Status" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Try Again" })).toBeNull();
  });
});
