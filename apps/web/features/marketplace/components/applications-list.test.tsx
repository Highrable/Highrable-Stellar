// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TConvexDoc } from "@repo/convex-client";

const selectFreelancer = vi.fn(async () => null);

vi.mock("convex/react", () => ({
  useMutation: () => selectFreelancer,
  useQuery: () => ({ name: "Maya Santos", coreSkills: ["Branding", "Logos"] }),
}));
vi.mock("@/core/wallet/hooks/use-wallet", () => ({
  useWallet: () => ({ address: "GCLIENT", signTransaction: vi.fn(), walletState: {} }),
}));
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => ({
    walletAddress: "GCLIENT",
    isConnected: true,
    canSignEscrowTransactions: true,
    walletType: "external_wallet",
  }),
}));
vi.mock("@/features/common", () => ({
  showSuccessToast: vi.fn(),
  showWarningToast: vi.fn(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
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

afterEach(() => {
  cleanup();
  selectFreelancer.mockClear();
});

const job = {
  _id: "job1",
  title: "Logo for a bakery",
  budget: 250,
  asset: "USDC",
  clientWallet: "GCLIENT",
  status: "open",
} as unknown as TConvexDoc<"jobs">;

const applications = [
  {
    _id: "app1",
    jobId: "job1",
    freelancerWallet: "GFREELANCERWALLETADDRESS",
    proposal: "I design logos for small food businesses.",
    createdAt: 0,
  },
] as unknown as TConvexDoc<"applications">[];

describe("ApplicationsList", () => {
  it("shows applicants by name and hires only after confirming", async () => {
    const { ApplicationsList } = await import("./applications-list");
    render(
      <ApplicationsList
        job={job}
        escrow={null}
        applications={applications}
        isLoading={false}
        onSelected={() => {}}
      />,
    );

    expect(screen.getByText("Maya Santos")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Hire Maya Santos" }));
    expect(selectFreelancer).not.toHaveBeenCalled();
    expect(screen.getByText("Hire Maya Santos?")).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Hire" }));
    });
    expect(selectFreelancer).toHaveBeenCalledTimes(1);
    expect(selectFreelancer).toHaveBeenCalledWith({
      jobId: "job1",
      clientWallet: "GCLIENT",
      freelancerWallet: "GFREELANCERWALLETADDRESS",
    });
  });

  it("offers a way forward when nobody has applied", async () => {
    const { ApplicationsList } = await import("./applications-list");
    render(
      <ApplicationsList
        job={job}
        escrow={null}
        applications={[]}
        isLoading={false}
        onSelected={() => {}}
      />,
    );
    expect(screen.getByText("No Proposals Yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy Job Link" })).toBeTruthy();
  });
});
