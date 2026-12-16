// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TConvexId } from "@repo/convex-client";

import { WorkAgreementSetupPanel } from "./components";
import { describeRevisions } from "./lib/agreement-status";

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
vi.mock("@/features/attachments/components", () => ({ AttachmentPreviewCard: () => null }));
vi.mock("@/features/common", () => ({ showWarningToast: vi.fn() }));
vi.mock("@repo/ui/components/ui-customs/rich-text-editor", () => ({ RichTextEditor: () => null }));
vi.mock("@repo/ui/components/ui-customs/rich-text-content", () => ({
  RichTextContent: ({ html }: { html: string }) => <div>{html}</div>,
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

const jobId = "job1" as TConvexId<"jobs">;
const agreement = (status: string) => ({
  _id: "a1",
  jobId,
  title: "Logo for a Bakery",
  status,
  agreementType: "highrable_generated",
  version: 1,
  paymentAmount: 250,
  paymentAssetSymbol: "USDC",
  clientWallet: "GCLIENT",
  freelancerWallet: "GFREELANCER",
  revisionPolicy: "fixed",
  revisionLimit: 2,
  contentMarkdown: "# Work Agreement\n- Scope: three logo concepts",
});

describe("WorkAgreementSetupPanel", () => {
  it("lets the client send a draft and asks before cancelling", () => {
    data = { "work_agreements:getWorkAgreementByJob": agreement("draft") };
    render(<WorkAgreementSetupPanel jobId={jobId} viewerRole="client" />);

    expect(screen.getByText("Check the terms, then send them to the freelancer.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Review and Send" }));

    expect(screen.getByText("Step 1 of 3")).toBeTruthy();
    expect(screen.getByText("Up to 2 rounds of changes")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send to Freelancer" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cancel Agreement" }));
    expect(screen.getByText("Cancel This Agreement?")).toBeTruthy();
    expect(calls).not.toContain("work_agreements:cancelWorkAgreementDraft");
  });

  it("asks the freelancer to tick the box before accepting, and for a reason when declining", () => {
    viewer = "GFREELANCER";
    data = { "work_agreements:getWorkAgreementByJob": agreement("pending_acceptance") };
    render(<WorkAgreementSetupPanel jobId={jobId} viewerRole="freelancer" />);

    fireEvent.click(screen.getByRole("button", { name: "Review and Accept" }));
    expect(screen.getByText("Step 2 of 3")).toBeTruthy();

    const accept = screen.getByRole("button", { name: "Accept Agreement" }) as HTMLButtonElement;
    expect(accept.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(accept.disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Decline" }));
    expect(screen.getByText("Decline This Agreement?")).toBeTruthy();
    expect(screen.getByText("What would you like the client to change?")).toBeTruthy();
  });

  it("shows the create form to the client and an empty state to the freelancer", () => {
    data = { "work_agreements:getWorkAgreementByJob": null };
    const { unmount } = render(<WorkAgreementSetupPanel jobId={jobId} viewerRole="client" />);
    expect(screen.getByRole("button", { name: "Create Draft" })).toBeTruthy();
    unmount();

    viewer = "GFREELANCER";
    render(<WorkAgreementSetupPanel jobId={jobId} viewerRole="freelancer" />);
    expect(screen.getByText("No Agreement Yet")).toBeTruthy();
  });
});

describe("describeRevisions", () => {
  it("says the change terms in plain words", () => {
    expect(describeRevisions("fixed", 1)).toBe("Up to 1 round of changes");
    expect(describeRevisions("unlimited")).toBe("Unlimited rounds of changes");
    expect(describeRevisions("none")).toBe("No rounds of changes included");
    expect(describeRevisions(undefined)).toBe("Not set");
  });
});
