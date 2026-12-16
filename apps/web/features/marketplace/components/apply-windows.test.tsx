// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TMilestoneApplicationGate } from "../types";
import type { TConvexDoc } from "@repo/convex-client";

const applyToMilestone = vi.fn(async () => null);
const push = vi.fn();
let onboardingComplete = true;

vi.mock("convex/react", () => ({
  useMutation: () => applyToMilestone,
  useQuery: () => ({ name: "Maya Santos" }),
}));
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => ({
    walletAddress: "GFREELANCER",
    isConnected: true,
    walletType: "external_wallet",
  }),
}));
vi.mock("@/core/wallet/components/wallet-connect-trigger", () => ({
  WalletConnectTrigger: () => null,
}));
vi.mock("@/features/onboarding", () => ({
  useOnboardingState: () => ({
    isConnected: true,
    isLoading: false,
    isComplete: onboardingComplete,
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("./showcase-work-selector", () => ({ ShowcaseWorkSelector: () => null }));
vi.mock("@/features/common", () => ({
  sanitizeMultilineInput: (value: string) => value.trim(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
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
  applyToMilestone.mockClear();
  push.mockClear();
  onboardingComplete = true;
});

const TEXT = "I design logos for bakeries and can deliver in four days.";

describe("JobApplicationDialog (Find Work)", () => {
  async function renderDialog(onSubmit: () => Promise<boolean>) {
    const { JobApplicationDialog } = await import("./job-application-dialog");
    render(
      <JobApplicationDialog
        isOpen
        isSubmitting={false}
        jobTitle="Logo for a bakery"
        budget={250}
        asset="USDC"
        trustSafetyNoticeType="unfunded"
        errorMessage={null}
        onOpenChange={() => {}}
        onSubmit={onSubmit}
      />,
    );
  }

  it("reviews, sends once and shows Proposal Sent", async () => {
    const onSubmit = vi.fn(async () => true);
    await renderDialog(onSubmit);
    expect(screen.getByText(/don't start work until they do/)).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/I've done similar work/), {
      target: { value: TEXT },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review Proposal" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send Proposal" }));
    });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(TEXT, null);
    expect(screen.getAllByText("Proposal Sent").length).toBeGreaterThan(0);
  });

  it("sends people to onboarding first when their profile isn't finished", async () => {
    onboardingComplete = false;
    const onSubmit = vi.fn(async () => true);
    await renderDialog(onSubmit);
    fireEvent.change(screen.getByPlaceholderText(/I've done similar work/), {
      target: { value: TEXT },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review Proposal" }));
    expect(push).toHaveBeenCalledWith("/onboarding");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("ApplyToMilestoneForm", () => {
  it("applies for the milestone only after review", async () => {
    const { ApplyToMilestoneForm } = await import("./apply-to-milestone-form");
    render(
      <ApplyToMilestoneForm
        job={{ _id: "job1", title: "Brand kit", clientWallet: "GCLIENT" } as never}
        milestone={
          {
            _id: "m1",
            title: "Logo",
            amount: 100,
            asset: "USDC",
            status: "open",
          } as unknown as TConvexDoc<"milestones">
        }
        applicationGate={{ canApply: true, message: "" } as unknown as TMilestoneApplicationGate}
        applications={[]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Apply for This Milestone" }));
    fireEvent.change(screen.getByPlaceholderText(/I've done similar work/), {
      target: { value: TEXT },
    });
    fireEvent.click(screen.getByRole("button", { name: "Review Proposal" }));
    expect(applyToMilestone).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send Proposal" }));
    });
    expect(applyToMilestone).toHaveBeenCalledTimes(1);
    expect(applyToMilestone).toHaveBeenCalledWith({
      jobId: "job1",
      milestoneId: "m1",
      freelancerWallet: "GFREELANCER",
      walletType: "external_wallet",
      proposal: TEXT,
    });
  });
});
