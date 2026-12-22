// @vitest-environment jsdom

import ServiceInquiryRoute, {
  metadata,
} from "@/app/marketplace/services/inquiries/[inquiryId]/page";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  TGetServiceInquiryDetailArgs,
  TGetServiceInquiryDetailResult,
} from "@repo/convex-client";

const mocks = vi.hoisted(() => ({
  address: "wallet-a",
  token: "token-a",
  read: vi.fn<(args: TGetServiceInquiryDetailArgs) => Promise<TGetServiceInquiryDetailResult>>(),
  thread: vi.fn(),
}));
vi.mock("@/features/chat/components/conversation-thread", () => ({
  ConversationThread: (props: { parentType: string; parentId: string }) => {
    mocks.thread(props);
    return <p>Private thread</p>;
  },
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
    expect(getFunctionName(ref)).toBe("service_inquiries:getServiceInquiryDetail");
    return mocks.read;
  },
}));

const detail = { role: "client", listingTitle: "Private design brief", status: "open" } as const;
const route = (inquiryId = "private-id") =>
  ServiceInquiryRoute({ params: Promise.resolve({ inquiryId }) });

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.address = "wallet-a";
  mocks.token = "token-a";
  mocks.read.mockResolvedValue(detail);
});
afterEach(() => {
  cleanup();
  mocks.read.mockReset();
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
});
