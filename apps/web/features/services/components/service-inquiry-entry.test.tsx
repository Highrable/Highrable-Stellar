// @vitest-environment jsdom

import ServiceInquiryRoute from "@/app/marketplace/services/inquiries/[inquiryId]/page";
import { MessagesPage } from "@/features/chat/messages-page";
import { SocialSessionProvider } from "@/features/newsfeed/session";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  calls,
  CLIENT,
  FREELANCER,
  INQUIRY_ID,
  LISTING_ID,
  LISTING_TITLE,
  OUTSIDER,
  resetInquiryBackend,
  seedDiscussion,
  seedOffer,
  type TAccount,
} from "../testing/private-inquiry-backend";
import { ServiceDetailPage } from "./service-detail-page";

// The listing, inbox and discussion screens are real and share one in-memory backend.
// Only the wallet, the session request and Convex are replaced.
const mocks = vi.hoisted(() => ({
  identity: { isConnected: true, walletAddress: "", walletType: "external_wallet" },
  session: vi.fn(),
}));

vi.mock("@/core/wallet/hooks/use-highrable-wallet-identity", () => ({
  useHighrableWalletIdentity: () => mocks.identity,
}));
vi.mock("@/core/wallet/hooks/use-wallet", () => ({
  useWallet: () => ({ authenticateWallet: vi.fn() }),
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
}));
vi.mock("convex/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("convex/react")>()),
  ...(await import("../testing/private-inquiry-backend")).convexHooks,
}));

const DISCUSSION_PATH = "/marketplace/services/inquiries/";
const discussionLink = () => screen.queryByRole("link", { name: "Open private discussion" });
const inquiryRows = () => screen.queryAllByRole("link", { name: /Service inquiry/ });

function signIn(account: TAccount) {
  mocks.identity = { ...mocks.identity, walletAddress: account.wallet };
}

/** Replaces the current screen, as a separate visit by `account` would. */
function visit(account: TAccount, page: React.ReactNode) {
  cleanup();
  signIn(account);
  return render(<SocialSessionProvider>{page}</SocialSessionProvider>);
}

async function openListing(account: TAccount) {
  visit(account, <ServiceDetailPage serviceId={LISTING_ID} />);
  return screen.findByRole("button", { name: "Request this service" });
}

async function requestService(account: TAccount) {
  fireEvent.click(await openListing(account));
  await screen.findByText("Inquiry Open");
  return discussionLink()!.getAttribute("href")!;
}

async function openClientsInbox(account: TAccount) {
  visit(account, <MessagesPage />);
  fireEvent.click(await screen.findByRole("button", { name: "Clients" }));
}

/** Renders the private route from the ID in a link, so a wrong link cannot pass. */
async function follow(account: TAccount, href: string) {
  expect(href.startsWith(DISCUSSION_PATH)).toBe(true);
  const inquiryId = decodeURIComponent(href.slice(DISCUSSION_PATH.length));
  const page = await ServiceInquiryRoute({ params: Promise.resolve({ inquiryId }) });
  visit(account, page);
}

async function send(body: string) {
  const composer = await screen.findByRole("textbox", { name: "Message text" });
  fireEvent.change(composer, { target: { value: body } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await screen.findByText(body, { selector: "article p" });
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  resetInquiryBackend();
  mocks.session.mockImplementation(async ({ address }: { address: string }) => {
    const account = [CLIENT, FREELANCER, OUTSIDER].find(({ wallet }) => wallet === address);
    return { token: account?.token, expiresAt: Date.now() + 60_000 };
  });
});

afterEach(() => {
  cleanup();
  mocks.session.mockReset();
  vi.unstubAllGlobals();
});

describe("two paths into one private discussion", () => {
  it("takes the client's request and the freelancer's inbox to the same messages", async () => {
    const clientHref = await requestService(CLIENT);
    expect(clientHref).toBe(DISCUSSION_PATH + INQUIRY_ID);
    await follow(CLIENT, clientHref);
    expect(await screen.findByText("You’re the client")).toBeTruthy();
    await send("Could you share your timeline?");

    await openClientsInbox(FREELANCER);
    const [row, ...others] = inquiryRows();
    expect(others).toEqual([]);
    expect(row!.textContent).toContain(LISTING_TITLE);
    expect(row!.textContent).toContain("Could you share your timeline?");
    expect(row!.getAttribute("href")).toBe(clientHref);
    await follow(FREELANCER, row!.getAttribute("href")!);
    expect(await screen.findByText("You’re the freelancer")).toBeTruthy();
    expect(screen.getByText("Could you share your timeline?")).toBeTruthy();
    await send("Two weeks works for me.");

    await follow(CLIENT, clientHref);
    const region = await screen.findByRole("region", { name: "Messages" });
    expect(await within(region).findByText("Two weeks works for me.")).toBeTruthy();
  });

  it("shows the freelancer the inquiry before the client opens the discussion", async () => {
    await openClientsInbox(FREELANCER);
    expect(screen.getByText("No client conversations yet")).toBeTruthy();
    expect(inquiryRows()).toEqual([]);

    const clientHref = await requestService(CLIENT);
    await openClientsInbox(FREELANCER);
    expect(inquiryRows().map((row) => row.getAttribute("href"))).toEqual([clientHref]);
    expect(calls.open).not.toHaveBeenCalled();
  });

  it("returns the client to the existing messages after a repeat request", async () => {
    seedDiscussion();
    const href = await requestService(CLIENT);
    await openClientsInbox(CLIENT);
    expect(inquiryRows().map((row) => row.getAttribute("href"))).toEqual([href]);
    await follow(CLIENT, href);
    expect(await screen.findByText("Two weeks works for me.")).toBeTruthy();
  });

  it("shows both participants the same current offer version", async () => {
    seedDiscussion();
    seedOffer({ scope: "First scope" });
    seedOffer({ scope: "Revised scope" });

    async function expectCurrentOffer() {
      const panel = await screen.findByRole("region", { name: "Private offer" });
      const heading = await within(panel).findByRole("heading", { name: /^Current version/ });
      expect(heading.textContent).toBe("Current version 2 · proposed");
      expect(within(panel).getByText("Revised scope").closest("details")).toBeNull();
      expect(within(panel).getByText("First scope").closest("details")).toBeTruthy();
    }

    await follow(CLIENT, await requestService(CLIENT));
    await expectCurrentOffer();
    expect(screen.getByRole("button", { name: "Accept offer" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Revise offer" })).toBeNull();

    await openClientsInbox(FREELANCER);
    await follow(FREELANCER, inquiryRows()[0]!.getAttribute("href")!);
    await expectCurrentOffer();
    expect(screen.getByRole("button", { name: "Revise offer" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Accept offer" })).toBeNull();
  });
});

describe("pending and failed entry", () => {
  it("shows no link until the request is saved", async () => {
    let save!: (inquiryId: string) => void;
    calls.request.mockReturnValueOnce(
      new Promise((resolve) => {
        save = resolve;
      }),
    );
    const button = await openListing(CLIENT);
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.textContent).toBe("Sending request…");
    expect(discussionLink()).toBeNull();
    expect(calls.request).toHaveBeenCalledOnce();

    save(INQUIRY_ID);
    await waitFor(() =>
      expect(discussionLink()?.getAttribute("href")).toBe(DISCUSSION_PATH + INQUIRY_ID),
    );
  });

  it("reaches the one saved inquiry when a lost response is retried", async () => {
    const saveInquiry = calls.request.getMockImplementation()!;
    calls.request.mockImplementationOnce(async (args) => {
      await saveInquiry(args);
      throw new Error("Private backend detail");
    });
    fireEvent.click(await openListing(CLIENT));
    expect((await screen.findByRole("alert")).textContent).toContain("safely try again");
    expect(screen.queryByText(/Private backend detail/)).toBeNull();
    expect(discussionLink()).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Inquiry Open");
    const href = discussionLink()!.getAttribute("href")!;
    expect(calls.request.mock.calls[1]).toEqual(calls.request.mock.calls[0]);
    await openClientsInbox(FREELANCER);
    expect(inquiryRows().map((row) => row.getAttribute("href"))).toEqual([href]);
  });

  it("retries a failed discussion load from the inbox link without a new request", async () => {
    seedDiscussion();
    await openClientsInbox(FREELANCER);
    calls.detail.mockRejectedValueOnce(new Error("Private backend detail"));
    await follow(FREELANCER, inquiryRows()[0]!.getAttribute("href")!);
    expect((await screen.findByRole("alert")).textContent).toContain("couldn’t load");
    expect(screen.queryByText(LISTING_TITLE)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Could you share your timeline?")).toBeTruthy();
    expect(calls.detail.mock.calls[1]).toEqual(calls.detail.mock.calls[0]);
    expect(calls.request).not.toHaveBeenCalled();
  });
});

describe("unrelated account", () => {
  it("gets no inbox link and no content from a shared link", async () => {
    seedDiscussion();
    await openClientsInbox(OUTSIDER);
    expect(screen.getByText("No client conversations yet")).toBeTruthy();
    expect(inquiryRows()).toEqual([]);
    expect(screen.queryByText(LISTING_TITLE)).toBeNull();

    await follow(OUTSIDER, DISCUSSION_PATH + INQUIRY_ID);
    expect(await screen.findByText("Discussion Unavailable")).toBeTruthy();
    expect(screen.queryByText(LISTING_TITLE)).toBeNull();
    expect(screen.queryByText("Could you share your timeline?")).toBeNull();
  });

  it("drops the freelancer's inquiry link when the wallet changes in place", async () => {
    seedDiscussion();
    const inbox = (
      <SocialSessionProvider>
        <MessagesPage />
      </SocialSessionProvider>
    );
    signIn(FREELANCER);
    const view = render(inbox);
    fireEvent.click(await screen.findByRole("button", { name: "Clients" }));
    expect(inquiryRows()).toHaveLength(1);

    signIn(OUTSIDER);
    view.rerender(React.cloneElement(inbox));
    expect(inquiryRows()).toEqual([]);
    fireEvent.click(await screen.findByRole("button", { name: "Clients" }));
    expect(screen.getByText("No client conversations yet")).toBeTruthy();
    expect(inquiryRows()).toEqual([]);
  });
});
