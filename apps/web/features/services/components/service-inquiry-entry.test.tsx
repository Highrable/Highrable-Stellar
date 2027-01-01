// @vitest-environment jsdom

import ServiceInquiryRoute from "@/app/marketplace/services/inquiries/[inquiryId]/page";
import { MessagesPage } from "@/features/chat/messages-page";
import { toDatetimeLocalValue } from "@/features/deadlines/lib";
import { SocialSessionProvider } from "@/features/newsfeed/session";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
// Only the wallet, the session request, Convex, the asset config and the date picker are replaced.
const mocks = vi.hoisted(() => ({
  identity: { isConnected: true, walletAddress: "", walletType: "external_wallet" },
  session: vi.fn(),
}));

vi.mock("@/core/config/env", () => ({
  env: {
    NEXT_PUBLIC_STELLAR_NETWORK: "testnet",
    NEXT_PUBLIC_STELLAR_NETWORK_PASSPHRASE: "Test SDF Network ; September 2015",
    NEXT_PUBLIC_STABLECOIN_TOKEN_CONTRACT_ID: `C${"A".repeat(55)}`,
    NEXT_PUBLIC_STABLECOIN_DECIMALS: 7,
    NEXT_PUBLIC_STABLECOIN_SYMBOL: "USDC",
    NEXT_PUBLIC_NATIVE_XLM_TOKEN_CONTRACT_ID: undefined,
  },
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
vi.mock("@repo/ui/components/ui-customs/date-time-picker", () => ({
  DateTimePicker: ({
    id,
    value,
    onValueChange,
  }: {
    id?: string;
    value: string;
    onValueChange: (value: string) => void;
  }) => (
    <input
      id={id}
      aria-label="Delivery Deadline"
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
    />
  ),
}));

// Accessible-role queries over the whole page are slow in jsdom when the machine is busy.
vi.setConfig({ testTimeout: 20_000 });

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

/** Builds the private route from the ID in a link, so a wrong link cannot pass. */
function discussionPage(href: string) {
  expect(href.startsWith(DISCUSSION_PATH)).toBe(true);
  const inquiryId = decodeURIComponent(href.slice(DISCUSSION_PATH.length));
  return ServiceInquiryRoute({ params: Promise.resolve({ inquiryId }) });
}

async function follow(account: TAccount, href: string) {
  return visit(account, await discussionPage(href));
}

/** Enters through Messages → Clients, where the inquiry must have exactly one row. */
async function followInbox(account: TAccount) {
  await openClientsInbox(account);
  const hrefs = inquiryRows().map((row) => row.getAttribute("href")!);
  expect(hrefs).toHaveLength(1);
  await follow(account, hrefs[0]!);
  return hrefs[0]!;
}

async function send(body: string) {
  const composer = await screen.findByRole("textbox", { name: "Message text" });
  fireEvent.change(composer, { target: { value: body } });
  fireEvent.click(screen.getByRole("button", { name: "Send message" }));
  await screen.findByText(body, { selector: "article p" });
}

function enter(name: string, value: string) {
  fireEvent.change(screen.getByLabelText(name), { target: { value } });
}

const clickButton = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function readTerms(list: Element) {
  return Object.fromEntries(
    [...list.querySelectorAll("dt")].map((term) => [
      term.textContent,
      term.nextElementSibling?.textContent,
    ]),
  );
}

/** Every version in the offer panel, current first. Close the offer form before calling it. */
async function readOffer() {
  const panel = await screen.findByRole("region", { name: "Private offer" });
  const heading = await within(panel).findByRole("heading", { name: /^Current version/ });
  return {
    current: heading.textContent,
    history: [...panel.querySelectorAll("summary")].map((summary) => summary.textContent),
    terms: [...panel.querySelectorAll("dl")].map(readTerms),
  };
}

/** Holds the next call until the returned function lets the backend answer it. */
function holdNext(call: typeof calls.propose) {
  const respond = call.getMockImplementation()!;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  call.mockImplementationOnce(async (args) => {
    await gate;
    return respond(args);
  });
  return () => act(async () => release());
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

describe("request to offer review", () => {
  it("takes a first offer from the freelancer's inbox to the client's review", async () => {
    const clientHref = await requestService(CLIENT);
    expect(await followInbox(FREELANCER)).toBe(clientHref);
    fireEvent.click(await screen.findByRole("button", { name: "Create offer" }));
    const deadline = toDatetimeLocalValue(Date.now() + 86_400_000);
    enter("Scope", "Design a logo");
    enter("Deliverables", "SVG files");
    enter("Amount", "120");
    enter("Delivery Deadline", deadline);
    enter("Review Window (Days)", "5");
    clickButton("Preview Offer");
    clickButton("Send Offer");

    const sent = await readOffer();
    expect(sent).toEqual({
      current: "Current version 1 · proposed",
      history: [],
      terms: [
        {
          Scope: "Design a logo",
          Deliverables: "SVG files",
          Amount: "120 USDC",
          "Asset contract": `C${"A".repeat(55)}`,
          "Delivery deadline (UTC)": new Date(deadline).toISOString(),
          "Review window": "120 hours",
        },
      ],
    });

    await follow(CLIENT, clientHref);
    expect(await readOffer()).toEqual(sent);
    clickButton("Accept offer");
    const dialog = await screen.findByRole("dialog", { name: "Accept Version 1 for 120 USDC?" });
    const reviewed = within(dialog).getByRole("group", { name: "Version 1 terms" });
    expect(readTerms(reviewed)).toEqual(sent.terms[0]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    // Each visit mounts the page again, as a reload would.
    await follow(CLIENT, clientHref);
    expect(await readOffer()).toEqual(sent);
    expect(await followInbox(FREELANCER)).toBe(clientHref);
    expect(await readOffer()).toEqual(sent);
    expect(calls.propose).toHaveBeenCalledOnce();
  });

  it("keeps the current offer and its history after a repeat request", async () => {
    const href = await requestService(CLIENT);
    seedOffer({ scope: "First scope" }, "declined");
    seedOffer({ scope: "Revised scope", amount: "300" });
    await follow(CLIENT, href);
    const before = await readOffer();
    expect(before.current).toBe("Current version 2 · proposed");
    expect(before.history).toEqual(["Version 1 · declined"]);
    expect(before.terms.map(({ Scope }) => Scope)).toEqual(["Revised scope", "First scope"]);

    expect(await requestService(CLIENT)).toBe(href);
    expect(calls.request).toHaveBeenCalledTimes(2);
    await follow(CLIENT, href);
    expect(await readOffer()).toEqual(before);
    expect(await followInbox(FREELANCER)).toBe(href);
    expect(await readOffer()).toEqual(before);
    expect(calls.propose).not.toHaveBeenCalled();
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
    seedOffer({ scope: "Private scope" });
    await openClientsInbox(OUTSIDER);
    expect(screen.getByText("No client conversations yet")).toBeTruthy();
    expect(inquiryRows()).toEqual([]);
    expect(screen.queryByText(LISTING_TITLE)).toBeNull();

    await follow(OUTSIDER, DISCUSSION_PATH + INQUIRY_ID);
    expect(await screen.findByText("Discussion Unavailable")).toBeTruthy();
    expect(screen.queryByText(LISTING_TITLE)).toBeNull();
    expect(screen.queryByText("Could you share your timeline?")).toBeNull();
    expect(screen.queryByRole("region", { name: "Private offer" })).toBeNull();
    expect(screen.queryByText("Private scope")).toBeNull();
    expect(calls.offer).not.toHaveBeenCalled();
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

  it.each([
    { pending: "proposal", held: calls.propose, action: "Send Offer", stored: "Drafted scope" },
    { pending: "refresh", held: calls.offer, action: "Refresh offer", stored: "Newer scope" },
  ])(
    "never shows a previous account's draft when a delayed $pending arrives",
    async ({ pending, held, action, stored }) => {
      seedDiscussion();
      seedOffer({ scope: "First scope" });
      const href = DISCUSSION_PATH + INQUIRY_ID;
      const view = await follow(FREELANCER, href);
      /** Changes the wallet while the discussion page stays open. */
      async function switchTo(account: TAccount) {
        const page = await discussionPage(href);
        signIn(account);
        view.rerender(<SocialSessionProvider>{page}</SocialSessionProvider>);
      }
      function expectNothingPrivate() {
        expect(document.body.textContent).not.toMatch(
          /Drafted scope|First scope|Newer scope|Offer Sent|Review Your Offer/,
        );
        expect(screen.queryByRole("region", { name: "Private offer" })).toBeNull();
      }

      fireEvent.click(await screen.findByRole("button", { name: "Revise offer" }));
      enter("Scope", "Drafted scope");
      clickButton("Preview Offer");
      expect(screen.getByText("Drafted scope")).toBeTruthy();
      const release = holdNext(held);
      const callsBefore = held.mock.calls.length;
      clickButton(action);
      expect(held).toHaveBeenCalledTimes(callsBefore + 1);
      if (pending === "refresh") seedOffer({ scope: "Newer scope" });

      await switchTo(OUTSIDER);
      expectNothingPrivate();
      expect(await screen.findByText("Discussion Unavailable")).toBeTruthy();
      await release();
      expect(screen.getByText("Discussion Unavailable")).toBeTruthy();
      expectNothingPrivate();

      await switchTo(FREELANCER);
      const offer = await readOffer();
      expect(offer.current).toBe("Current version 2 · proposed");
      expect(offer.terms.map(({ Scope }) => Scope)).toEqual([stored, "First scope"]);
      expect(screen.getByRole("button", { name: "Revise offer" })).toBeTruthy();
      expect(screen.queryByLabelText("Scope")).toBeNull();
      expect(screen.queryByRole("button", { name: "Send Offer" })).toBeNull();
      expect(calls.offer.mock.calls.every(([args]) => args.sessionToken === FREELANCER.token)).toBe(
        true,
      );
    },
  );
});
