// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TConvexDoc } from "@repo/convex-client";

import { CancelWorkButton } from "./cancel-work-button";

let viewer = "GCLIENT";
let data: Record<string, unknown> = {};
const calls: string[] = [];

vi.mock("convex/react", () => ({
  useMutation: (ref: unknown) =>
    vi.fn(async () => {
      calls.push(getFunctionName(ref as never));
      return null;
    }),
  useQuery: (ref: unknown, args: unknown) =>
    args === "skip" ? undefined : data[getFunctionName(ref as never)],
}));
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => ({
    walletAddress: viewer,
    isConnected: true,
    walletType: "external_wallet",
  }),
}));
vi.mock("../hooks/use-cancellation-actions", () => ({
  useCancellationActions: () => ({
    executeCancellation: vi.fn(),
    isPending: false,
    error: null,
    success: null,
    txExplorerUrl: null,
  }),
}));
vi.mock("@/features/work-agreements/components", () => ({ AgreementReferenceCard: () => null }));
vi.mock("@/features/common", () => ({
  sanitizeMultilineInput: (value: string) => value.trim(),
  showWarningToast: vi.fn(),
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
  viewer = "GCLIENT";
  data = {};
  calls.length = 0;
});

const job = {
  _id: "job1",
  title: "Logo for a Bakery",
  clientWallet: "GCLIENT",
  selectedFreelancerWallet: "GFREELANCER",
} as unknown as TConvexDoc<"jobs">;
const escrow = {
  _id: "esc1",
  clientWallet: "GCLIENT",
  freelancerWallet: "GFREELANCER",
} as unknown as TConvexDoc<"escrows">;
const eligibility = (overrides: Record<string, unknown> = {}) => ({
  blocked: false,
  canRequest: true,
  canCancelImmediately: false,
  canExecuteOnChain: false,
  requiresFreelancerResponse: true,
  suggestedAction: "request_cancellation",
  reason: null,
  warnings: [],
  proofSubmitted: false,
  ...overrides,
});

describe("CancelWorkButton", () => {
  it("lets the client ask to cancel once the details and the box are filled in", () => {
    data = { "cancellations:getCancellationEligibility": eligibility() };
    render(<CancelWorkButton job={job} escrow={escrow} />);

    fireEvent.click(screen.getByRole("button", { name: "Ask to Cancel" }));
    const send = screen
      .getAllByRole("button", { name: "Ask to Cancel" })
      .at(-1) as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "The scope changed." } });
    fireEvent.click(screen.getByRole("checkbox"));
    expect(send.disabled).toBe(false);
  });

  it("disables the button and says why when cancelling is blocked", () => {
    data = {
      "cancellations:getCancellationEligibility": eligibility({
        blocked: true,
        canRequest: false,
        reason: "Work was sent. Review it or open a dispute.",
      }),
    };
    render(<CancelWorkButton job={job} escrow={escrow} />);
    const button = screen.getByRole("button", { name: "Can't Cancel Now" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.title).toBe("Work was sent. Review it or open a dispute.");
  });

  it("asks the freelancer to confirm before accepting a cancellation", () => {
    viewer = "GFREELANCER";
    const request = {
      _id: "req1",
      requestNumber: "CR-7",
      status: "pending_freelancer_response",
      freelancerResponseStatus: "pending",
      freelancerWallet: "GFREELANCER",
      clientWallet: "GCLIENT",
      reasonCategory: "changed_requirements",
      reasonText: "We no longer need a logo.",
    };
    data = {
      "cancellations:getCancellationEligibility": eligibility(),
      "cancellations:getActiveCancellationRequestForParent": request,
      "cancellations:getLatestCancellationRequestForParent": request,
    };
    render(<CancelWorkButton job={job} escrow={escrow} />);

    fireEvent.click(screen.getByRole("button", { name: "Respond" }));
    expect(screen.getByText("The Client Wants to Cancel")).toBeTruthy();
    expect(screen.getByText("Changed Requirements")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Accept Cancellation" }));
    expect(screen.getByText("Accept the Cancellation?")).toBeTruthy();
    expect(calls).not.toContain("cancellations:respondToCancellationRequest");
  });
});
