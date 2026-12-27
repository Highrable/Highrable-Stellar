// @vitest-environment jsdom

import ServiceInquiryRoute from "@/app/marketplace/services/inquiries/[inquiryId]/page";
import { SocialSessionProvider } from "@/features/newsfeed/session";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  calls,
  CLIENT,
  CONVERSATION_ID,
  FREELANCER,
  INQUIRY_ID,
  LISTING_TITLE,
  OUTSIDER,
  resetInquiryBackend,
  seedDiscussion,
  type TAccount,
} from "../testing/private-inquiry-backend";

// Everything from the route down to the message composer is real, including the session provider.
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

const QUESTION = "Could you share your timeline?";
const ANSWER = "Two weeks works for me.";

const messagesRegion = () => screen.findByRole("region", { name: "Messages" });
// An open confirm dialog hides the page behind it from the accessibility tree.
const composer = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Message text", hidden: true });
const sendButton = () => screen.getByRole("button", { name: "Send message" });
const inquiryStatus = () => screen.getByText(/Inquiry status/).parentElement?.textContent;

function signIn(account: TAccount) {
  mocks.identity = { ...mocks.identity, isConnected: true, walletAddress: account.wallet };
}

async function discussion() {
  const page = await ServiceInquiryRoute({ params: Promise.resolve({ inquiryId: INQUIRY_ID }) });
  return <SocialSessionProvider>{page}</SocialSessionProvider>;
}

async function openAs(account: TAccount) {
  signIn(account);
  const view = render(await discussion());
  await screen.findByText(ANSWER);
  return view;
}

async function confirmClose() {
  fireEvent.click(screen.getByRole("button", { name: "Close discussion" }));
  fireEvent.click(await screen.findByRole("button", { name: "Close Discussion" }));
}

function expectNoPrivateContent() {
  for (const text of [LISTING_TITLE, QUESTION, ANSWER, CLIENT.name, FREELANCER.name]) {
    expect(screen.queryByText(text)).toBeNull();
  }
  expect(screen.queryByRole("textbox", { hidden: true })).toBeNull();
  expect(screen.queryByRole("button", { name: "Close discussion", hidden: true })).toBeNull();
}

function expectReadOnlyHistory() {
  expect(inquiryStatus()).toContain("Closed");
  expect(screen.getByText(QUESTION)).toBeTruthy();
  expect(screen.getByText(ANSWER)).toBeTruthy();
  expect(screen.getByText(/This discussion is closed\./).getAttribute("role")).toBe("status");
  expect(composer().disabled).toBe(true);
  expect(sendButton().hasAttribute("disabled")).toBe(true);
  for (const name of ["Reply", "Delete", "Close discussion"]) {
    expect(screen.queryByRole("button", { name, hidden: true })).toBeNull();
  }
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
  resetInquiryBackend();
  seedDiscussion();
  mocks.identity = { isConnected: true, walletAddress: "", walletType: "external_wallet" };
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

describe("private inquiry conversation", () => {
  it("carries text and replies between the client and the freelancer", async () => {
    const client = await openAs(CLIENT);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(LISTING_TITLE);
    expect(screen.getByText("You’re the client")).toBeTruthy();
    fireEvent.change(composer(), { target: { value: "Can we start Monday?" } });
    fireEvent.click(sendButton());
    expect(await screen.findByText("Can we start Monday?")).toBeTruthy();
    await waitFor(() => expect(composer().value).toBe(""));
    client.unmount();

    await openAs(FREELANCER);
    expect(screen.getByText("You’re the freelancer")).toBeTruthy();
    const received = screen.getByText("Can we start Monday?").closest("article")!;
    fireEvent.click(within(received).getByRole("button", { name: "Reply" }));
    fireEvent.change(composer(), { target: { value: "Monday is fine." } });
    fireEvent.keyDown(composer(), { key: "Enter" });
    const reply = (await screen.findByText("Monday is fine.")).closest("article")!;
    expect(within(reply).getByText(`Replying to ${CLIENT.name}`)).toBeTruthy();
    expect(calls.send).toHaveBeenLastCalledWith({
      conversationId: CONVERSATION_ID,
      sessionToken: FREELANCER.token,
      body: "Monday is fine.",
      attachmentIds: [],
      replyToMessageId: "message-3",
    });
  });

  it("keeps the draft and hides backend detail when a send fails, then sends it once", async () => {
    await openAs(CLIENT);
    calls.send.mockRejectedValueOnce(new Error("Private backend detail"));
    fireEvent.change(composer(), { target: { value: "Is the price fixed?" } });
    fireEvent.click(sendButton());
    expect((await screen.findByRole("alert")).textContent).toContain("Message not sent");
    expect(screen.queryByText(/Private backend detail/)).toBeNull();
    expect(composer().value).toBe("Is the price fixed?");

    fireEvent.click(sendButton());
    await waitFor(() => expect(composer().value).toBe(""));
    const region = await messagesRegion();
    expect(within(region).getAllByText("Is the price fixed?")).toHaveLength(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("loads before showing content and recovers from a failed lookup", async () => {
    let fail!: (error: Error) => void;
    calls.detail.mockReturnValueOnce(
      new Promise((_, reject) => {
        fail = reject;
      }),
    );
    signIn(CLIENT);
    render(await discussion());
    await waitFor(() => expect(calls.detail).toHaveBeenCalledOnce());
    expect(screen.getByRole("status").textContent).toContain("Loading private discussion");
    expectNoPrivateContent();

    await act(async () => fail(new Error("Private backend detail")));
    expect(screen.getByRole("alert").textContent).toContain("couldn’t load");
    expect(screen.queryByText(/Private backend detail/)).toBeNull();
    expectNoPrivateContent();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(ANSWER)).toBeTruthy();
  });
});

describe("closing the conversation", () => {
  it("leaves both participants the same history without write actions", async () => {
    const client = await openAs(CLIENT);
    fireEvent.click(screen.getAllByRole("button", { name: "Reply" })[0]!);
    expect(screen.getByRole("button", { name: "Cancel reply" })).toBeTruthy();
    await confirmClose();
    await waitFor(expectReadOnlyHistory);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.queryByRole("button", { name: "Cancel reply" })).toBeNull();
    expect(calls.close).toHaveBeenCalledWith({
      inquiryId: INQUIRY_ID,
      sessionToken: CLIENT.token,
    });
    client.unmount();

    await openAs(FREELANCER);
    expectReadOnlyHistory();
    fireEvent.keyDown(composer(), { key: "Enter" });
    expect(calls.send).not.toHaveBeenCalled();
    expect(calls.remove).not.toHaveBeenCalled();
  });

  it("stays writable after a failed close and locks on the retry", async () => {
    await openAs(FREELANCER);
    calls.close.mockRejectedValueOnce(new Error("Private backend detail"));
    await confirmClose();
    expect((await screen.findByRole("alert")).textContent).toContain("couldn’t close");
    expect(screen.queryByText(/Private backend detail/)).toBeNull();
    expect(inquiryStatus()).toContain("Open");
    expect(composer().disabled).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Close Discussion" }));
    await waitFor(expectReadOnlyHistory);
    expect(calls.close).toHaveBeenCalledTimes(2);
  });
});

describe("switching accounts", () => {
  it("clears the discussion and the unsent draft on disconnect", async () => {
    const view = await openAs(CLIENT);
    fireEvent.change(composer(), { target: { value: "Unsent client draft" } });
    mocks.identity = { ...mocks.identity, isConnected: false, walletAddress: "" };
    view.rerender(await discussion());
    expect(screen.getByRole("button", { name: "Connect wallet" })).toBeTruthy();
    expectNoPrivateContent();

    signIn(CLIENT);
    view.rerender(await discussion());
    expect(await screen.findByText(ANSWER)).toBeTruthy();
    expect(composer().value).toBe("");
  });

  it("hides everything from an unrelated wallet and never queries the thread for it", async () => {
    const view = await openAs(CLIENT);
    signIn(OUTSIDER);
    view.rerender(await discussion());
    // The old account's content is gone before the new session is verified.
    expectNoPrivateContent();
    expect(await screen.findByText("Discussion Unavailable")).toBeTruthy();
    expectNoPrivateContent();
    const outsiderReads = calls.query.mock.calls.filter(
      ([, args]) => args.sessionToken === OUTSIDER.token,
    );
    expect(outsiderReads).toEqual([]);
  });

  it("reloads the other participant's view without the first one's draft or dialog", async () => {
    const view = await openAs(CLIENT);
    fireEvent.change(composer(), { target: { value: "Unsent client draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Close discussion" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    signIn(FREELANCER);
    view.rerender(await discussion());
    expectNoPrivateContent();

    expect(await screen.findByText("You’re the freelancer")).toBeTruthy();
    expect(screen.getByText(ANSWER)).toBeTruthy();
    expect(composer().value).toBe("");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls.close).not.toHaveBeenCalled();
  });

  it("ignores a detail result that arrives after the wallet changed", async () => {
    let finish!: (detail: unknown) => void;
    calls.detail.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    signIn(CLIENT);
    const view = render(await discussion());
    await waitFor(() => expect(calls.detail).toHaveBeenCalledOnce());
    signIn(OUTSIDER);
    view.rerender(await discussion());
    expect(await screen.findByText("Discussion Unavailable")).toBeTruthy();
    await act(async () => finish({ role: "client", listingTitle: LISTING_TITLE, status: "open" }));
    expect(screen.getByText("Discussion Unavailable")).toBeTruthy();
    expectNoPrivateContent();
  });
});
