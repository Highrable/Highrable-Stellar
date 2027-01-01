// @vitest-environment jsdom

import ServiceInquiryRoute, {
  metadata,
} from "@/app/marketplace/services/inquiries/[inquiryId]/page";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  TCloseServiceInquiryArgs,
  TCloseServiceInquiryResult,
  TGetServiceInquiryDetailArgs,
  TGetServiceInquiryDetailResult,
} from "@repo/convex-client";

const mocks = vi.hoisted(() => ({
  address: "wallet-a",
  token: "token-a",
  read: vi.fn<(args: TGetServiceInquiryDetailArgs) => Promise<TGetServiceInquiryDetailResult>>(),
  close: vi.fn<(args: TCloseServiceInquiryArgs) => Promise<TCloseServiceInquiryResult>>(),
  offerRead: vi.fn(),
  decision: vi.fn(),
  signTransaction: vi.fn(),
  thread: vi.fn(),
}));
vi.mock("@/features/chat/components/conversation-thread", () => ({
  ConversationThread: (props: { parentType: string; parentId: string; readOnly?: boolean }) => {
    mocks.thread(props);
    return <p>Private thread</p>;
  },
}));
vi.mock("@/core/wallet/context/wallet-context", () => ({
  useWalletContext: () => ({ signTransaction: mocks.signTransaction }),
}));
vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => ({
    walletAddress: mocks.address,
    walletType: "external_wallet",
    isConnected: !!mocks.address,
  }),
}));
vi.mock("@/core/wallet/components/wallet-connect-trigger", () => ({
  WalletConnectTrigger: () => <button type="button">Connect wallet</button>,
}));
vi.mock("@/features/newsfeed/session", () => ({
  SocialSession: ({ children }: { children: React.ReactNode }) => children,
  useSocialSession: () => ({ token: mocks.token, status: <p>Verify wallet</p> }),
}));
vi.mock("convex/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("convex/react")>()),
  useAction: (ref: FunctionReference<"action">) => {
    if (getFunctionName(ref).endsWith(":getServiceInquiryOffer")) return mocks.offerRead;
    expect(getFunctionName(ref)).toBe("service_inquiries:getServiceInquiryDetail");
    return mocks.read;
  },
  useMutation: (ref: FunctionReference<"mutation">) => {
    if (getFunctionName(ref).endsWith(":decideServiceInquiryOffer")) return mocks.decision;
    expect(getFunctionName(ref)).toBe("service_inquiries:closeServiceInquiry");
    return mocks.close;
  },
}));

const detail = { role: "client", listingTitle: "Private design brief", status: "open" } as const;
const route = (inquiryId = "private-id") =>
  ServiceInquiryRoute({ params: Promise.resolve({ inquiryId }) });

function pendingOffer() {
  const version = {
    versionNumber: 1,
    terms: {
      scope: "Design",
      deliverables: "Mockups",
      amount: "12",
      assetContractId: "fixture",
      deliveryDeadlineAt: 1900000000000,
      reviewWindowSeconds: 86400,
    },
  };
  const offer = { offerId: "offer-a", currentVersion: 1, versions: [version] };
  return { version, offer };
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  // Render the confirm dialog as the desktop Radix dialog.
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  mocks.address = "wallet-a";
  mocks.token = "token-a";
  mocks.offerRead.mockResolvedValue({ status: "open", offer: null });
  mocks.read.mockResolvedValue(detail);
});
afterEach(() => {
  cleanup();
  mocks.read.mockReset();
  mocks.close.mockReset();
  mocks.decision.mockReset();
  mocks.signTransaction.mockClear();
  mocks.offerRead.mockReset();
  mocks.thread.mockClear();
  vi.unstubAllGlobals();
});

describe("private inquiry route", () => {
  it("keeps metadata generic and waits for a verified account before reading", async () => {
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.title).toBe("Private Discussion");
    mocks.address = "";
    const view = render(await route());
    expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
    mocks.address = "wallet-a";
    mocks.token = "";
    view.rerender(await route());
    expect(screen.getByText("Verify wallet")).toBeTruthy();
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.thread).not.toHaveBeenCalled();
    mocks.token = "verified";
    view.rerender(await route());
    expect(await screen.findByText(detail.listingTitle)).toBeTruthy();
    expect(mocks.read).toHaveBeenCalledWith({ sessionToken: "verified", inquiryId: "private-id" });
    expect(screen.getByText("You’re the client")).toBeTruthy();
    expect(mocks.thread).toHaveBeenCalledWith({
      parentType: "service_inquiry",
      parentId: "private-id",
      readOnly: false,
    });
    mocks.token = "";
    view.rerender(await route());
    expect(screen.queryByText(detail.listingTitle)).toBeNull();
    expect(screen.queryByText("Private thread")).toBeNull();
    expect(screen.getByText("Verify wallet")).toBeTruthy();
  });

  it("drops previously loaded details before a replacement session resolves", async () => {
    const view = render(await route());
    expect(await screen.findByText(detail.listingTitle)).toBeTruthy();
    mocks.read.mockReturnValueOnce(new Promise(() => {}));
    mocks.token = "replacement";
    view.rerender(await route());
    expect(screen.queryByText(detail.listingTitle)).toBeNull();
    expect(screen.getByRole("status").textContent).toContain("Loading");
    mocks.address = "";
    view.rerender(await route());
    expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
  });

  it.each(["bad id", "missing", "unrelated", "forbidden"])(
    "uses a generic fallback for %s",
    async (id) => {
      if (id === "forbidden")
        mocks.read.mockRejectedValueOnce(
          new ConvexError({ code: "FORBIDDEN", message: "sensitive" }),
        );
      else mocks.read.mockResolvedValueOnce(null);
      render(await route(id));
      expect(await screen.findByText("Discussion Unavailable")).toBeTruthy();
      expect(mocks.thread).not.toHaveBeenCalled();
      expect(screen.queryByText(/sensitive|Private design brief/)).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
    },
  );

  it("retries a failed lookup without exposing its error", async () => {
    mocks.read.mockRejectedValueOnce(new Error("sensitive"));
    render(await route());
    expect((await screen.findByRole("alert")).textContent).not.toContain("sensitive");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(detail.listingTitle)).toBeTruthy();
    expect(mocks.read).toHaveBeenCalledTimes(2);
  });

  it.each(["wallet", "route", "session"])(
    "discards late results after a %s change",
    async (change) => {
      let finish!: (data: TGetServiceInquiryDetailResult) => void;
      mocks.read.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      const view = render(await route());
      expect(screen.getByRole("status").textContent).toContain("Loading");
      if (change === "wallet") mocks.address = "wallet-b";
      if (change === "session") mocks.token = "new-token";
      const id = change === "route" ? "next-id" : "private-id";
      mocks.read.mockResolvedValueOnce({
        ...detail,
        listingTitle: "Current brief",
        role: "freelancer",
      });
      view.rerender(await route(id));
      expect(await screen.findByText("Current brief")).toBeTruthy();
      expect(mocks.read).toHaveBeenLastCalledWith({ inquiryId: id, sessionToken: mocks.token });
      await act(async () => finish(detail));
      expect(screen.queryByText(detail.listingTitle)).toBeNull();
      expect(screen.getByText("You’re the freelancer")).toBeTruthy();
    },
  );

  it("refreshes the status and exact offer history after client acceptance", async () => {
    const { version, offer } = pendingOffer();
    mocks.offerRead
      .mockResolvedValueOnce({ status: "offer_sent", offer })
      .mockResolvedValueOnce({ status: "offer_sent", offer })
      .mockResolvedValue({
        status: "accepted",
        offer: { ...offer, versions: [{ ...version, decision: { status: "accepted" } }] },
      });
    const view = render(await route());
    fireEvent.click(await screen.findByRole("button", { name: "Accept offer" }));
    fireEvent.click(await screen.findByRole("button", { name: "Accept Offer" }));
    expect(
      await screen.findByRole("heading", { name: /Current version 1.*accepted/i }),
    ).toBeTruthy();
    expect(mocks.decision).toHaveBeenCalledWith({
      inquiryId: "private-id",
      sessionToken: "token-a",
      offerId: "offer-a",
      expectedVersion: 1,
      decision: "accepted",
      operationId: expect.any(String),
    });
    expect(screen.queryByRole("button", { name: "Accept offer" })).toBeNull();
    const displayedTerms = () =>
      within(screen.getByRole("region", { name: "Private offer" }))
        .getAllByRole("definition")
        .map((field) => field.textContent?.trim());
    const clientTerms = displayedTerms();
    expect(clientTerms).toEqual([
      "Design",
      "Mockups",
      "12",
      "fixture",
      new Date(version.terms.deliveryDeadlineAt).toISOString(),
      "24 hours",
    ]);
    mocks.address = "wallet-freelancer";
    mocks.token = "freelancer-session";
    mocks.read.mockResolvedValue({ ...detail, role: "freelancer", status: "accepted" });
    view.rerender(await route());
    await screen.findByText("You’re the freelancer");
    await screen.findByRole("heading", { name: /Current version 1.*accepted/i });
    expect(displayedTerms()).toEqual(clientTerms);
    expect(mocks.offerRead).toHaveBeenLastCalledWith({
      inquiryId: "private-id",
      sessionToken: "freelancer-session",
    });
    expect(screen.queryByRole("button", { name: /accept offer|decline offer/i })).toBeNull();
  });

  it("retries a failed decline with the same operation and keeps the declined terms", async () => {
    const { offer, version } = pendingOffer();
    let declined = false;
    mocks.offerRead.mockImplementation(async () =>
      declined
        ? {
            status: "open",
            offer: { ...offer, versions: [{ ...version, decision: { status: "declined" } }] },
          }
        : { status: "offer_sent", offer },
    );
    mocks.decision
      .mockRejectedValueOnce(new Error("Connection interrupted"))
      .mockImplementationOnce(async () => {
        declined = true;
      });
    render(await route());
    fireEvent.click(await screen.findByRole("button", { name: "Decline offer" }));
    const dialog = within(await screen.findByRole("dialog"));
    fireEvent.click(dialog.getByRole("button", { name: "Decline Offer" }));
    expect(await dialog.findByRole("alert")).toBeTruthy();
    expect(declined).toBe(false);
    fireEvent.click(dialog.getByRole("button", { name: "Decline Offer" }));
    await screen.findByRole("heading", { name: /Current version 1.*declined/i });
    expect(mocks.decision).toHaveBeenCalledTimes(2);
    const first = mocks.decision.mock.calls[0]![0];
    expect(first).toMatchObject({
      expectedVersion: 1,
      decision: "declined",
      operationId: expect.any(String),
    });
    expect(mocks.decision.mock.calls[1]![0]).toEqual(first);
    expect(screen.getByText(/Inquiry status/).parentElement?.textContent).toContain("Open");
    expect(mocks.signTransaction).not.toHaveBeenCalled();
    expect(screen.getByText("Mockups")).toBeTruthy();
    expect(screen.getByText("Private thread")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: /pay|fund|sign transaction/i })).toBeNull();
    expect(mocks.close).not.toHaveBeenCalled();
  });

  it.each(["before confirmation", "during the write"])(
    "requires fresh review when terms change %s",
    async (timing) => {
      const snapshot = (version: number) => ({
        status: "offer_sent",
        offer: {
          offerId: "offer-a",
          currentVersion: version,
          versions: [
            {
              versionNumber: version,
              terms: {
                scope: "Design",
                deliverables: "Mockups",
                amount: "12",
                assetContractId: "fixture",
                deliveryDeadlineAt: 1900000000000,
                reviewWindowSeconds: 86400,
              },
            },
          ],
        },
      });
      mocks.offerRead.mockResolvedValueOnce(snapshot(1));
      if (timing === "during the write") {
        mocks.offerRead.mockResolvedValueOnce(snapshot(1));
        mocks.decision.mockRejectedValueOnce(
          new ConvexError({ code: "CONFLICT", message: "version changed" }),
        );
      }
      mocks.offerRead.mockResolvedValue(snapshot(2));
      render(await route());
      fireEvent.click(await screen.findByRole("button", { name: "Accept offer" }));
      fireEvent.click(await screen.findByRole("button", { name: "Accept Offer" }));
      expect(await screen.findByRole("heading", { name: /Current version 2/ })).toBeTruthy();
      expect(mocks.decision).toHaveBeenCalledTimes(timing === "during the write" ? 1 : 0);
      expect(screen.queryByRole("dialog")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Accept offer" }));
      const dialog = within(await screen.findByRole("dialog"));
      expect(dialog.getByText(/Accept Version 2 for/)).toBeTruthy();
      expect(mocks.decision).toHaveBeenCalledTimes(timing === "during the write" ? 1 : 0);
      mocks.decision.mockResolvedValueOnce(undefined);
      fireEvent.click(dialog.getByRole("button", { name: "Accept Offer" }));
      await waitFor(() =>
        expect(mocks.decision).toHaveBeenLastCalledWith(
          expect.objectContaining({ expectedVersion: 2, decision: "accepted" }),
        ),
      );
      expect(screen.getByText("Private thread")).toBeTruthy();
    },
  );

  it.each(["wallet", "session", "inquiry"])(
    "discards a late decision after a %s change",
    async (change) => {
      mocks.offerRead.mockResolvedValue({ status: "offer_sent", offer: pendingOffer().offer });
      let finish!: () => void;
      mocks.decision.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
      );
      const view = render(await route());
      fireEvent.click(await screen.findByRole("button", { name: "Accept offer" }));
      fireEvent.click(await screen.findByRole("button", { name: "Accept Offer" }));
      await waitFor(() => expect(mocks.decision).toHaveBeenCalledOnce());
      if (change === "wallet") mocks.address = "wallet-b";
      if (change === "session") mocks.token = "token-b";
      mocks.offerRead.mockResolvedValue({ status: "open", offer: null });
      view.rerender(await route(change === "inquiry" ? "inquiry-b" : "private-id"));
      expect(await screen.findByText("No offer yet.")).toBeTruthy();
      const reads = mocks.offerRead.mock.calls.length;
      await act(async () => finish());
      expect(mocks.offerRead).toHaveBeenCalledTimes(reads);
      expect(screen.queryByText("Mockups")).toBeNull();
      expect(screen.queryByRole("dialog")).toBeNull();
    },
  );

  describe("closing the discussion", () => {
    function deferClose() {
      let resolve!: (result: TCloseServiceInquiryResult) => void;
      let reject!: (error: unknown) => void;
      mocks.close.mockReturnValueOnce(
        new Promise((res, rej) => {
          resolve = res;
          reject = rej;
        }),
      );
      return { resolve, reject };
    }
    const closedId = "private-id" as TCloseServiceInquiryResult["inquiryId"];
    const statusText = () => screen.getByText(/Inquiry status/).parentElement?.textContent;
    const lastThread = () => mocks.thread.mock.lastCall?.[0];
    async function confirmClose() {
      fireEvent.click(await screen.findByRole("button", { name: "Close discussion" }));
      fireEvent.click(await screen.findByRole("button", { name: "Close Discussion" }));
    }

    it("updates the status and locks the same thread only after confirmation", async () => {
      const pending = deferClose();
      render(await route());
      await confirmClose();
      expect(mocks.close).toHaveBeenCalledWith({
        inquiryId: "private-id",
        sessionToken: "token-a",
      });
      expect(statusText()).toContain("Open");
      expect(lastThread()).toEqual({
        parentType: "service_inquiry",
        parentId: "private-id",
        readOnly: false,
      });
      mocks.offerRead.mockResolvedValue({ status: "closed", offer: null });
      await act(async () => pending.resolve({ inquiryId: closedId, status: "closed" }));
      expect(statusText()).toContain("Closed");
      expect(lastThread()).toEqual({
        parentType: "service_inquiry",
        parentId: "private-id",
        readOnly: true,
      });
      expect(screen.getByText("Private thread")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Close discussion" })).toBeNull();
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    });

    it("keeps the discussion open with a retryable alert when the close fails", async () => {
      const failed = deferClose();
      render(await route());
      await confirmClose();
      await act(async () =>
        failed.reject(new ConvexError({ code: "BAD_REQUEST", message: "sensitive" })),
      );
      expect((await screen.findByRole("alert")).textContent).toContain("couldn’t close");
      expect(screen.queryByText(/sensitive/)).toBeNull();
      expect(statusText()).toContain("Open");
      expect(lastThread()?.readOnly).toBe(false);
      mocks.offerRead.mockResolvedValue({ status: "closed", offer: null });
      mocks.close.mockResolvedValueOnce({ inquiryId: closedId, status: "closed" });
      fireEvent.click(screen.getByRole("button", { name: "Close Discussion" }));
      await waitFor(() => expect(statusText()).toContain("Closed"));
      expect(mocks.close).toHaveBeenCalledTimes(2);
      expect(lastThread()?.readOnly).toBe(true);
    });

    it("ignores a late close result after a wallet switch", async () => {
      const pending = deferClose();
      const view = render(await route());
      await confirmClose();
      mocks.address = "wallet-b";
      mocks.read.mockResolvedValueOnce({ ...detail, role: "freelancer" });
      view.rerender(await route());
      expect(await screen.findByText("You’re the freelancer")).toBeTruthy();
      await act(async () => pending.resolve({ inquiryId: closedId, status: "closed" }));
      expect(statusText()).toContain("Open");
      expect(lastThread()?.readOnly).toBe(false);
    });
  });
});
