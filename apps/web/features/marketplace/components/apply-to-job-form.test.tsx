// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TConvexDoc } from "@repo/convex-client";

const applyToJob = vi.fn(async () => null);

vi.mock("convex/react", () => ({
  useMutation: () => applyToJob,
  useQuery: () => ({ name: "Maya Santos", coreSkills: ["Branding"] }),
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
  applyToJob.mockClear();
});

const job = {
  _id: "job1",
  title: "Logo for a bakery",
  budget: 250,
  asset: "USDC",
  clientWallet: "GCLIENT",
  status: "open",
} as unknown as TConvexDoc<"jobs">;

describe("ApplyToJobForm", () => {
  it("checks the proposal, shows a review, keeps text on Back, then sends once", async () => {
    const { ApplyToJobForm } = await import("./apply-to-job-form");
    render(
      <ApplyToJobForm
        job={job}
        hasApplied={false}
        isCheckingApplicationStatus={false}
        onApplied={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Apply for This Job" }));
    const box = screen.getByPlaceholderText(/I've done similar work/);

    fireEvent.change(box, { target: { value: "Hi" } });
    fireEvent.click(screen.getByRole("button", { name: "Review Proposal" }));
    expect(
      screen.getByText("Write at least 10 characters about how you'd do the job."),
    ).toBeTruthy();

    const text = "I design logos for bakeries and can deliver in four days.";
    fireEvent.change(box, { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: "Review Proposal" }));
    expect(screen.getByText("This is what the client will see.")).toBeTruthy();
    expect(screen.getByText(text)).toBeTruthy();
    expect(applyToJob).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(
      (screen.getByPlaceholderText(/I've done similar work/) as HTMLTextAreaElement).value,
    ).toBe(text);

    fireEvent.click(screen.getByRole("button", { name: "Review Proposal" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send Proposal" }));
    });
    expect(applyToJob).toHaveBeenCalledTimes(1);
    expect(applyToJob).toHaveBeenCalledWith({
      jobId: "job1",
      freelancerWallet: "GFREELANCER",
      walletType: "external_wallet",
      proposal: text,
    });
    expect(screen.getAllByText("Proposal Sent").length).toBeGreaterThan(0);
  });
});
