// @vitest-environment jsdom

import { SessionRequestError } from "@/core/wallet/auth/social-session-client";
import { SocialSessionProvider } from "@/features/newsfeed/session";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { getFunctionName, type FunctionReference } from "convex/server";
import { ConvexError } from "convex/values";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ServiceDetailPage } from "./service-detail-page";
import { ServiceRequestConfirmation } from "./service-request";

const mocks = vi.hoisted(() => ({
  identity: { isConnected: true, walletAddress: "wallet-a", walletType: "external_wallet" },
  session: vi.fn(),
  authenticate: vi.fn(),
  verifyPasskey: vi.fn(),
  request: vi.fn(),
  published: true,
}));

vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => mocks.identity,
}));
vi.mock("@/core/wallet/hooks/use-wallet", () => ({
  useWallet: () => ({ authenticateWallet: mocks.authenticate }),
}));
vi.mock("@/core/wallet/passkey-smart-account-context", () => ({
  usePasskeySmartAccount: () => ({ credentialId: "credential" }),
}));
vi.mock("@/core/wallet/components/wallet-connect-trigger", () => ({
  WalletConnectTrigger: () => <button type="button">Connect wallet</button>,
}));
vi.mock("@/core/wallet/auth/social-session-client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/core/wallet/auth/social-session-client")>()),
  requestVerifiedSession: mocks.session,
  verifyPasskey: mocks.verifyPasskey,
}));
vi.mock("convex/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("convex/react")>()),
  useConvex: () => ({}),
  useQuery: (query: FunctionReference<"query">, args: { listingId: string } | "skip") => {
    if (args === "skip") return undefined;
    if (getFunctionName(query) !== "service_listings:getPublishedListing") return { _id: "viewer" };
    if (!mocks.published) return null;
    return {
      _id: args.listingId,
      title: "Design a banner",
      category: "design",
      description: "A custom banner for your site",
      freelancer: { displayName: "Mia Reyes" },
    };
  },
  useMutation: (mutation: FunctionReference<"mutation">) => {
    expect(getFunctionName(mutation)).toBe("service_listings:requestServiceListing");
    return mocks.request;
  },
}));

function detail(serviceId = "listing-a") {
  return (
    <SocialSessionProvider>
      <ServiceDetailPage serviceId={serviceId} />
    </SocialSessionProvider>
  );
}

const requestButton = () => screen.findByRole("button", { name: "Request this service" });
const discussionLink = () => screen.queryByRole("link", { name: "Open private discussion" });
const verified = (token: string) => ({ token, expiresAt: Date.now() + 60_000 });

beforeEach(() => {
  vi.stubGlobal("React", React);
  mocks.identity = { isConnected: true, walletAddress: "wallet-a", walletType: "external_wallet" };
  mocks.published = true;
  mocks.session.mockResolvedValue(verified("token-a"));
  mocks.request.mockResolvedValue("saved-inquiry");
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe("service inquiry from a public detail", () => {
  it.each(["wallet", "passkey"])("requires %s proof before an explicit request", async (method) => {
    if (method === "passkey") mocks.identity.walletType = "passkey_smart_account";
    mocks.session.mockRejectedValueOnce(new SessionRequestError("Verify", 401));
    mocks.verifyPasskey.mockResolvedValue(verified("passkey-token"));
    render(detail());
    const verify = await screen.findByRole("button", { name: "Verify " + method });
    expect(screen.queryByRole("button", { name: "Request this service" })).toBeNull();
    fireEvent.click(verify);
    const submit = await requestButton();
    expect(method === "wallet" ? mocks.authenticate : mocks.verifyPasskey).toHaveBeenCalledOnce();
    expect(mocks.request).not.toHaveBeenCalled();
    fireEvent.click(submit);
    expect(await screen.findByText("saved-inquiry")).toBeTruthy();
    expect(mocks.request).toHaveBeenCalledWith({
      sessionToken: method === "wallet" ? "token-a" : "passkey-token",
      listingId: "listing-a",
    });
    expect(screen.queryByRole("button")).toBeNull();
    expect(discussionLink()?.getAttribute("href")).toBe(
      "/marketplace/services/inquiries/saved-inquiry",
    );
  });

  it("follows the same saved inquiry when a repeat request returns it again", async () => {
    const first = render(detail());
    fireEvent.click(await requestButton());
    expect(await screen.findByText("saved-inquiry")).toBeTruthy();
    expect(discussionLink()?.getAttribute("href")).toBe(
      "/marketplace/services/inquiries/saved-inquiry",
    );
    first.unmount();

    render(detail());
    fireEvent.click(await requestButton());
    expect(await screen.findByText("saved-inquiry")).toBeTruthy();
    expect(discussionLink()?.getAttribute("href")).toBe(
      "/marketplace/services/inquiries/saved-inquiry",
    );
    expect(mocks.request).toHaveBeenCalledTimes(2);
    expect(mocks.request.mock.calls[1]).toEqual(mocks.request.mock.calls[0]);
  });

  it("builds the discussion link from the exact returned inquiry ID", async () => {
    mocks.request.mockResolvedValueOnce("inq 1/a");
    render(detail());
    fireEvent.click(await requestButton());
    expect(await screen.findByText("inq 1/a")).toBeTruthy();
    expect(discussionLink()?.getAttribute("href")).toBe(
      "/marketplace/services/inquiries/inq%201%2Fa",
    );
  });

  it.each(["wallet address", "wallet type", "listing"])(
    "clears a visible confirmation after the %s changes",
    async (change) => {
      const view = render(detail());
      fireEvent.click(await requestButton());
      expect(await screen.findByText("Inquiry Open")).toBeTruthy();
      expect(discussionLink()).toBeTruthy();

      if (change === "wallet address") {
        mocks.identity.walletAddress = "wallet-b";
        mocks.session.mockResolvedValue(verified("token-b"));
      }
      if (change === "wallet type") {
        mocks.identity.walletType = "passkey_smart_account";
        mocks.session.mockResolvedValue(verified("passkey-token"));
      }
      view.rerender(detail(change === "listing" ? "listing-b" : "listing-a"));

      expect(await requestButton()).toBeTruthy();
      expect(screen.queryByText("Inquiry Open")).toBeNull();
      expect(screen.queryByText("saved-inquiry")).toBeNull();
      expect(discussionLink()).toBeNull();
      expect(mocks.request).toHaveBeenCalledOnce();
    },
  );

  it("keeps guest discovery free of requests and confirmations", async () => {
    mocks.identity = { isConnected: false, walletAddress: "", walletType: "external_wallet" };
    render(detail());
    expect(await screen.findByRole("heading", { name: "Design a banner" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
    expect(mocks.request).not.toHaveBeenCalled();
    expect(screen.queryByText("Inquiry Open")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("locks pending requests and retries the same listing after a transport failure", async () => {
    let reject!: (error: Error) => void;
    mocks.request.mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    );
    render(detail());
    const button = await requestButton();
    fireEvent.click(button);
    expect(button.hasAttribute("disabled")).toBe(true);
    fireEvent.click(button);
    expect(mocks.request).toHaveBeenCalledOnce();
    expect(screen.queryByRole("link")).toBeNull();
    reject(new Error("network"));
    expect((await screen.findByRole("alert")).textContent).toContain("try again");
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("saved-inquiry")).toBeTruthy();
    expect(discussionLink()?.getAttribute("href")).toBe(
      "/marketplace/services/inquiries/saved-inquiry",
    );
    expect(mocks.request).toHaveBeenCalledTimes(2);
    expect(mocks.request.mock.calls[1]).toEqual(mocks.request.mock.calls[0]);
  });

  it.each(["account", "listing", "unpublish", "disconnect"])(
    "discards a late confirmation after %s changes",
    async (change) => {
      let resolve!: (id: string) => void;
      mocks.request.mockReturnValueOnce(
        new Promise<string>((done) => {
          resolve = done;
        }),
      );
      const view = render(detail());
      fireEvent.click(await requestButton());
      if (change === "account") {
        mocks.identity.walletAddress = "wallet-b";
        mocks.session.mockResolvedValue(verified("token-b"));
      }
      if (change === "unpublish") mocks.published = false;
      if (change === "disconnect") mocks.identity.isConnected = false;
      view.rerender(detail(change === "listing" ? "listing-b" : "listing-a"));
      await act(async () => resolve("obsolete-inquiry"));
      expect(screen.queryByText("obsolete-inquiry")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
      if (change === "unpublish") {
        expect(screen.getByRole("heading", { name: "Service Unavailable" })).toBeTruthy();
        expect(screen.queryByText("Mia Reyes")).toBeNull();
        expect(screen.queryByRole("button")).toBeNull();
      } else if (change === "disconnect") {
        expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
      } else {
        fireEvent.click(await requestButton());
        expect(await screen.findByText("saved-inquiry")).toBeTruthy();
        expect(mocks.request).toHaveBeenLastCalledWith({
          listingId: change === "listing" ? "listing-b" : "listing-a",
          sessionToken: change === "account" ? "token-b" : "token-a",
        });
      }
    },
  );

  it.each([
    ["FORBIDDEN", "You cannot request your own service listing."],
    ["BAD_REQUEST", "Complete onboarding before using this action."],
    ["NOT_FOUND", "This service is no longer available."],
  ])("does not offer a blind retry for %s", async (code, message) => {
    mocks.request.mockRejectedValueOnce(new ConvexError({ code, message }));
    render(detail());
    fireEvent.click(await requestButton());
    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("Inquiry Open")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("fixture confirmation", () => {
  it("links the saved inquiry to its private discussion when given a formatter", () => {
    render(
      <ServiceRequestConfirmation
        inquiryId="inq 1/a"
        getDiscussionHref={(id) => `/marketplace/services/inquiries/${encodeURIComponent(id)}`}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("inq 1/a");
    expect(discussionLink()?.getAttribute("href")).toBe(
      "/marketplace/services/inquiries/inq%201%2Fa",
    );
  });

  it("shows only the inquiry ID without a formatter", () => {
    render(<ServiceRequestConfirmation inquiryId="saved-inquiry" />);
    expect(screen.getByRole("status").textContent).toContain("saved-inquiry");
    expect(screen.queryByRole("link")).toBeNull();
  });
});
