// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName } from "convex/server";
import React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { TConvexDoc } from "@repo/convex-client";

let viewer = "GFREELANCER";
let data: Record<string, unknown> = {};

vi.mock("convex/react", () => ({
  useMutation: () => vi.fn(async () => null),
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
vi.mock("@/core/wallet/hooks/use-wallet", () => ({
  useWallet: () => ({ signTransaction: vi.fn() }),
}));
vi.mock("@/features/attachments/components", () => ({
  AttachmentList: () => null,
  AttachmentUploader: () => null,
}));
vi.mock("@/features/deadlines", () => ({ DeadlineBadge: () => null }));
vi.mock("@/features/common", () => ({
  showErrorToast: vi.fn(),
  showSuccessToast: vi.fn(),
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
  viewer = "GFREELANCER";
  data = {};
});

const job = {
  _id: "job1",
  title: "Logo for a bakery",
  clientWallet: "GCLIENT",
  status: "funded",
} as unknown as TConvexDoc<"jobs">;
const escrow = {
  _id: "e1",
  escrowId: "7",
  status: "funded",
  clientWallet: "GCLIENT",
  freelancerWallet: "GFREELANCER",
} as unknown as TConvexDoc<"escrows">;

function setData(submissions: unknown[]) {
  data = {
    "work_submissions:getSubmissionsByEscrow": submissions,
    "work_submissions:getLatestSubmissionForEscrow": submissions[0] ?? null,
    "revisions:getRevisionPolicyForParent": {
      revisionPolicy: "fixed",
      revisionLimit: 2,
      revisionCount: 0,
      remainingRevisions: 2,
    },
    "revisions:getActiveRevisionRequest": null,
    "revisions:getRevisionTimeline": [],
    "work_agreements:getAgreementStatusForParent": { status: "accepted" },
  };
}

async function openPanel() {
  const { WorkProofSubmissionPanel } = await import("./work-proof-submission-panel");
  render(<WorkProofSubmissionPanel job={job} escrow={escrow} />);
  fireEvent.click(screen.getAllByRole("button")[0]!);
}

describe("WorkProofSubmissionPanel", () => {
  it("shows the freelancer where they are and one clear send button", async () => {
    setData([]);
    await openPanel();
    expect(screen.getByText("Step 1 of 4")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send Preview" })).toBeTruthy();
    expect(screen.getByText(/can ask for changes 2 more times/)).toBeTruthy();
  });

  it("lets the client accept the preview or ask for changes", async () => {
    viewer = "GCLIENT";
    setData([{ _id: "s1", status: "submitted_for_review", submittedAt: 1, notes: "Done" }]);
    await openPanel();
    expect(screen.getByText("The Freelancer Sent Their Work")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Accept as Final" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Send Change Request" })).toBeTruthy();
    expect(screen.getAllByText("Waiting for Client Review").length).toBeGreaterThan(0);
  });

  it("asks the freelancer to record accepted work on Stellar", async () => {
    setData([{ _id: "s1", status: "accepted_for_final", submittedAt: 1, proofHash: "h" }]);
    await openPanel();
    expect(screen.getByText("The Client Accepted Your Work")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Record Final Work" })).toBeTruthy();
    expect(screen.getByText("Step 3 of 4")).toBeTruthy();
  });
});
